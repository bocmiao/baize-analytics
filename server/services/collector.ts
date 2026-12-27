import { z } from 'zod';
import type { BaizeDatabase } from '../db/database.js';
import type { SiteRow } from './auth.js';
import { defaultSiteConfig } from './auth.js';
import { ipMatchesRule, maskIpAddress, newId, privacyHash } from '../utils/crypto.js';
import {
  classifyTrafficSource,
  detectBot,
  extractGeoFromHeaders,
  formatCivilDate,
  normalizePath,
  parseUserAgent,
} from '../utils/parser.js';
import { realtimeBus } from './realtime-bus.js';

export const collectEventSchema = z.object({
  event_id: z.string().min(4).max(128).optional(),
  page_id: z.string().min(4).max(128).optional(),
  ts: z.number().int().optional(),
  type: z.enum(['pageview', 'event', 'heartbeat', 'vitals', 'revenue', 'identify']).default('pageview'),
  visitor_id: z.string().max(256).nullable().optional(),
  url: z.string().max(2048).optional().default(''),
  path: z.string().max(1024).optional().default('/'),
  referrer: z.string().max(2048).optional().default(''),
  title: z.string().max(256).optional().default(''),
  screen: z.string().max(64).optional().default(''),
  language: z.string().max(64).optional().default(''),
  event_name: z.string().max(128).optional(),
  utm_source: z.string().max(128).optional(),
  utm_medium: z.string().max(128).optional(),
  utm_campaign: z.string().max(128).optional(),
  utm_term: z.string().max(128).optional(),
  utm_content: z.string().max(128).optional(),
  visible_ms: z.number().min(0).max(600_000).optional(),
  vital_name: z.enum(['LCP', 'INP', 'CLS', 'TTFB', 'FCP']).optional(),
  vital_value: z.number().min(0).max(120_000).optional(),
  revenue: z.number().min(0).max(100_000_000).optional(),
  currency: z.string().max(8).optional(),
  order_id: z.string().max(128).optional(),
  user_id: z.string().max(256).optional(),
  props: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
});

export const collectEnvelopeSchema = z.object({
  protocol_version: z.number().int().optional().default(2),
  site_id: z.string().min(1).max(128),
  sdk: z.string().max(64).optional(),
  sent_at: z.number().optional(),
  bot_signal: z.string().max(64).optional(),
  events: z.array(collectEventSchema).min(1).max(50),
});

export type CollectEnvelope = z.infer<typeof collectEnvelopeSchema>;

interface SessionCacheEntry {
  sessionId: string;
  lastNavTs: number;
  dayKey: string;
  lastPvPath?: string;
  lastPvTs?: number;
}

export class CollectorService {
  private readonly sessionCache = new Map<string, SessionCacheEntry>();

  constructor(private readonly db: BaizeDatabase) {}

  ingest(
    envelope: CollectEnvelope,
    meta: {
      ip: string;
      userAgent: string;
      headers: Record<string, string | string[] | undefined>;
    },
  ): { accepted: number; ignored: boolean; bot: boolean } {
    const site = this.db.get<SiteRow>('SELECT * FROM sites WHERE id = ?', envelope.site_id);
    if (!site) {
      return { accepted: 0, ignored: true, bot: false };
    }

    const config = defaultSiteConfig(JSON.parse(site.config_json || '{}'));
    if (config.excludedIps.some((rule) => ipMatchesRule(meta.ip, rule))) {
      return { accepted: 0, ignored: true, bot: false };
    }

    const now = Date.now();
    const ua = parseUserAgent(meta.userAgent);
    const geo = extractGeoFromHeaders(meta.headers, meta.ip);
    const firstEv = envelope.events[0];
    const botCheck = detectBot(meta.userAgent, {
      screen: firstEv?.screen,
      language: (firstEv?.language || '').split(',')[0].trim(),
      isp: geo.isp,
      os: ua.os,
      browser: ua.browser,
      botSignal: envelope.bot_signal,
    });
    if (botCheck.isBot && botCheck.category) {
      const firstPath = normalizePath(firstEv?.path || '/');
      this.db.run(
        `INSERT INTO bot_hits(id, site_id, ts, bot_name, category, path, user_agent, masked_ip)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        newId(),
        site.id,
        now,
        botCheck.botName,
        botCheck.category,
        firstPath,
        meta.userAgent.slice(0, 512),
        maskIpAddress(meta.ip),
      );
      return { accepted: 0, ignored: false, bot: true };
    }

    const dayKey = formatCivilDate(now, site.timezone);
    const sessionTimeoutMs = (config.sessionTimeoutMinutes || 30) * 60_000;
    const ipHash = privacyHash(site.salt_secret, 'ip', dayKey, meta.ip);
    const maskedIp = maskIpAddress(meta.ip);

    let accepted = 0;
    const publishedLive: Parameters<typeof realtimeBus.publish>[1][] = [];

    this.db.transaction(() => {
      for (const ev of envelope.events) {
        const ts = ev.ts && Math.abs(now - ev.ts) < 7 * 86_400_000 ? ev.ts : now;
        const eventDay = formatCivilDate(ts, site.timezone);

        const visitorSeed =
          site.privacy_mode === 'cookieless' || !ev.visitor_id
            ? `cookieless:${eventDay}:${meta.ip}:${meta.userAgent}`
            : `std:${ev.visitor_id}`;
        const visitorHash = privacyHash(site.salt_secret, 'visitor', visitorSeed);

        // Determine new vs returning visitor
        let isNewVisitor = 0;
        if (site.privacy_mode === 'standard') {
          const seen = this.db.get<{ first_seen_ts: number }>(
            'SELECT first_seen_ts FROM visitor_first_seen WHERE site_id = ? AND visitor_hash = ?',
            site.id,
            visitorHash,
          );
          if (!seen) {
            isNewVisitor = 1;
            this.db.run(
              'INSERT OR IGNORE INTO visitor_first_seen(site_id, visitor_hash, first_seen_ts) VALUES (?, ?, ?)',
              site.id,
              visitorHash,
              ts,
            );
          } else if (
            ts - seen.first_seen_ts < sessionTimeoutMs ||
            formatCivilDate(seen.first_seen_ts, site.timezone) === eventDay
          ) {
            isNewVisitor = 1;
          }
        }

        // Stitch session within 30m navigation inactivity window & midnight civil boundary (51.LA parity)
        // Passive heartbeats/vitals attach to the active session WITHOUT extending inactivity timeout forever.
        const isNavAction =
          ev.type === 'pageview' ||
          ev.type === 'revenue' ||
          ev.type === 'identify' ||
          (ev.type === 'event' && ev.event_name !== 'scroll');

        const cacheKey = `${site.id}:${visitorHash}`;
        let cached = this.sessionCache.get(cacheKey);
        if (!cached) {
          const recent = this.db.get<{ session_id: string; ts: number; path: string }>(
            `SELECT session_id, ts, path FROM events
             WHERE site_id = ? AND visitor_hash = ? AND event_type IN ('pageview', 'event', 'revenue')
             ORDER BY ts DESC LIMIT 1`,
            site.id,
            visitorHash,
          );
          if (
            recent &&
            ts - recent.ts <= sessionTimeoutMs &&
            ts >= recent.ts - 60_000 &&
            formatCivilDate(recent.ts, site.timezone) === eventDay
          ) {
            cached = {
              sessionId: recent.session_id,
              lastNavTs: recent.ts,
              dayKey: eventDay,
              lastPvPath: recent.path,
              lastPvTs: recent.ts,
            };
          }
        }

        const path = normalizePath(ev.path || (ev.url ? safePathname(ev.url) : '/'));

        // Guard against rapid duplicate pageview on identical path (<2s, e.g. hydration replaceState / anchor click)
        if (
          ev.type === 'pageview' &&
          cached &&
          cached.lastPvPath === path &&
          cached.lastPvTs &&
          Math.abs(ts - cached.lastPvTs) < 2000
        ) {
          continue;
        }

        let sessionId: string;
        if (cached && cached.dayKey === eventDay && ts - cached.lastNavTs <= sessionTimeoutMs) {
          sessionId = cached.sessionId;
          if (isNavAction) {
            cached.lastNavTs = Math.max(cached.lastNavTs, ts);
          }
        } else {
          sessionId = newId();
          cached = { sessionId, lastNavTs: ts, dayKey: eventDay };
        }
        if (ev.type === 'pageview') {
          cached.lastPvPath = path;
          cached.lastPvTs = ts;
        }
        this.sessionCache.set(cacheKey, cached);
        if (this.sessionCache.size > 20_000) {
          const firstKey = this.sessionCache.keys().next().value;
          if (firstKey) this.sessionCache.delete(firstKey);
        }

        const source = classifyTrafficSource(
          ev.referrer,
          site.domain,
          ev.utm_medium,
          ev.utm_source,
          config.aiReferrerHosts,
        );

        const eventId = ev.event_id ? `${site.id}:${ev.event_id}` : newId();
        const pageId = ev.page_id || newId();
        const userIdHash =
          ev.user_id && site.privacy_mode === 'standard'
            ? privacyHash(site.salt_secret, 'uid', ev.user_id)
            : null;

        const cleanProps: Record<string, string | number | boolean> = {};
        if (ev.props) {
          for (const [k, v] of Object.entries(ev.props)) {
            if (!/(password|secret|token|email|phone|authorization)/i.test(k)) {
              cleanProps[k] = v;
            }
          }
        }

        // Auto-recover dropped initial pageview if an interaction/heartbeat arrives for an unseen page_id
        if ((ev.type === 'heartbeat' || ev.type === 'event') && ev.page_id) {
          const hasPvForPage = this.db.get<{ id: string }>(
            `SELECT id FROM events
             WHERE site_id = ? AND visitor_hash = ? AND page_id = ? AND event_type = 'pageview'
             LIMIT 1`,
            site.id,
            visitorHash,
            pageId,
          );
          if (!hasPvForPage) {
            const recoveredId = `${site.id}:pv:${pageId}`;
            const pvRes = this.db.run(
              `INSERT OR IGNORE INTO events(
                id, site_id, ts, event_type, event_name, visitor_hash, session_id, page_id,
                is_new_visitor, path, title, referrer_host, channel, search_engine,
                utm_source, utm_medium, utm_campaign, utm_term, utm_content,
                country, region, city, isp, device, browser, browser_version, os, os_version,
                screen, language, ip_hash, masked_ip, visible_ms, vital_name, vital_value,
                revenue, currency, user_id_hash, props_json
              ) VALUES (
                ?, ?, ?, 'pageview', NULL, ?, ?, ?,
                ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?, 0, NULL, NULL,
                0, NULL, ?, '{}'
              )`,
              recoveredId,
              site.id,
              Math.max(0, ts - Math.min(Number(ev.visible_ms ?? 1000), 15_000)),
              visitorHash,
              sessionId,
              pageId,
              isNewVisitor,
              path,
              ev.title || '',
              source.referrerHost,
              source.channel,
              source.searchEngine,
              ev.utm_source ?? null,
              ev.utm_medium ?? null,
              ev.utm_campaign ?? null,
              ev.utm_term ?? null,
              ev.utm_content ?? null,
              geo.country,
              geo.region,
              geo.city,
              geo.isp,
              ua.device,
              ua.browser,
              ua.browserVersion,
              ua.os,
              ua.osVersion,
              ev.screen || '',
              (ev.language || '').split(',')[0].trim(),
              ipHash,
              maskedIp,
              userIdHash,
            );
            if (pvRes.changes > 0) {
              accepted++;
              cached.lastPvPath = path;
              cached.lastPvTs = ts;
            }
          }
        }

        const result = this.db.run(
          `INSERT OR IGNORE INTO events(
            id, site_id, ts, event_type, event_name, visitor_hash, session_id, page_id,
            is_new_visitor, path, title, referrer_host, channel, search_engine,
            utm_source, utm_medium, utm_campaign, utm_term, utm_content,
            country, region, city, isp, device, browser, browser_version, os, os_version,
            screen, language, ip_hash, masked_ip, visible_ms, vital_name, vital_value,
            revenue, currency, user_id_hash, props_json
          ) VALUES (
            ?, ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?
          )`,
          eventId,
          site.id,
          ts,
          ev.type,
          ev.event_name ?? null,
          visitorHash,
          sessionId,
          pageId,
          isNewVisitor,
          path,
          ev.title || '',
          source.referrerHost,
          source.channel,
          source.searchEngine,
          ev.utm_source ?? null,
          ev.utm_medium ?? null,
          ev.utm_campaign ?? null,
          ev.utm_term ?? null,
          ev.utm_content ?? null,
          geo.country,
          geo.region,
          geo.city,
          geo.isp,
          ua.device,
          ua.browser,
          ua.browserVersion,
          ua.os,
          ua.osVersion,
          ev.screen || '',
          (ev.language || '').split(',')[0].trim(),
          ipHash,
          maskedIp,
          Math.round(ev.visible_ms ?? 0),
          ev.vital_name ?? null,
          ev.vital_value ?? null,
          ev.revenue ?? 0,
          ev.currency ?? null,
          userIdHash,
          JSON.stringify(cleanProps),
        );

        if (result.changes > 0) {
          accepted++;
          if (ev.type === 'pageview' || ev.type === 'event' || ev.type === 'revenue') {
            publishedLive.push({
              id: eventId,
              ts,
              eventType: ev.type,
              eventName: ev.event_name ?? null,
              path,
              title: ev.title || '',
              channel: source.channel,
              referrerHost: source.referrerHost,
              country: geo.country,
              region: geo.region,
              city: geo.city,
              device: ua.device,
              browser: ua.browser,
              os: ua.os,
              visitorHash: visitorHash.slice(0, 10),
            });
          }
        }
      }

      if (accepted > 0) {
        this.db.run('UPDATE sites SET last_event_at = ? WHERE id = ?', now, site.id);
      }
    });

    for (const item of publishedLive) {
      realtimeBus.publish(site.id, item);
    }

    return { accepted, ignored: false, bot: false };
  }
}

function safePathname(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return '/';
  }
}
