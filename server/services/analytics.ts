import type { SQLInputValue } from 'node:sqlite';
import { statSync } from 'node:fs';
import type { BaizeDatabase } from '../db/database.js';
import type {
  AnalyticsFilters,
  BotStatsResponse,
  BreakdownItem,
  Granularity,
  KpiDelta,
  KpiSummary,
  LocalInsight,
  OverviewPeriodRow,
  OverviewResponse,
  PageDetailResponse,
  RealtimeResponse,
  SiteAnnotation,
  StorageUsageResponse,
  TimeSeriesPoint,
  TodayPulseSummary,
  VisitSessionItem,
  VitalMetricSummary,
  VitalsResponse,
} from '../../shared/types.js';
import { formatBucketKey, formatCivilDate } from '../utils/parser.js';
import { ConversionService } from './conversion.js';

export interface EventRow {
  id: string;
  ts: number;
  event_type: 'pageview' | 'event' | 'heartbeat' | 'vitals' | 'revenue' | 'identify';
  event_name: string | null;
  visitor_hash: string;
  session_id: string;
  page_id: string;
  is_new_visitor: number;
  path: string;
  title: string;
  referrer_host: string;
  channel: string;
  search_engine: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  country: string;
  region: string;
  city: string;
  isp: string;
  device: string;
  browser: string;
  browser_version: string;
  os: string;
  os_version: string;
  screen: string;
  language: string;
  ip_hash: string;
  masked_ip: string;
  visible_ms: number;
  vital_name: string | null;
  vital_value: number | null;
  revenue: number;
  currency: string | null;
  props_json: string;
}

export interface DateRangeBounds {
  fromMs: number;
  toMs: number;
  fromIso: string;
  toIso: string;
  granularity: Granularity;
  prevFromMs: number;
  prevToMs: number;
}

/** Compute exact UTC timestamp for civil YYYY-MM-DD HH:mm:ss in a given IANA timezone. */
export function civilTimeToUtcMs(
  dateStr: string,
  hours: number,
  minutes: number,
  seconds: number,
  ms: number,
  timezone = 'Asia/Shanghai',
): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcGuess = Date.UTC(y, m - 1, d, hours, minutes, seconds, ms);
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(utcGuess));
    const map = Object.fromEntries(parts.map((p) => [p.type, Number(p.value)]));
    const asUtc = Date.UTC(map.year, map.month - 1, map.day, map.hour, map.minute, map.second, ms);
    const offset = asUtc - utcGuess;
    return utcGuess - offset;
  } catch {
    return utcGuess;
  }
}

export function resolveDateBounds(
  fromParam?: string,
  toParam?: string,
  granularityParam?: string,
  timezone = 'Asia/Shanghai',
): DateRangeBounds {
  const now = Date.now();
  const parseEdge = (raw: string | undefined, endOfDay: boolean, fallback: number): number => {
    if (!raw) return fallback;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const parsed = endOfDay
        ? civilTimeToUtcMs(raw, 23, 59, 59, 999, timezone)
        : civilTimeToUtcMs(raw, 0, 0, 0, 0, timezone);
      return Number.isFinite(parsed) ? parsed : fallback;
    }
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) ? parsed : fallback;
  };

  const todayCivil = formatCivilDate(now, timezone);
  const d6 = new Date(`${todayCivil}T12:00:00Z`);
  d6.setUTCDate(d6.getUTCDate() - 6);
  const defaultFrom = civilTimeToUtcMs(d6.toISOString().slice(0, 10), 0, 0, 0, 0, timezone);
  const defaultTo = civilTimeToUtcMs(todayCivil, 23, 59, 59, 999, timezone);

  let fromMs = parseEdge(fromParam, false, defaultFrom);
  let toMs = parseEdge(toParam, true, defaultTo);
  if (toMs <= fromMs) {
    toMs = fromMs + 86_400_000 - 1;
  }

  const spanDays = (toMs - fromMs) / 86_400_000;
  let granularity: Granularity = 'day';
  if (granularityParam === 'hour' || granularityParam === 'day' || granularityParam === 'week' || granularityParam === 'month') {
    granularity = granularityParam;
  } else if (spanDays <= 2.1) {
    granularity = 'hour';
  } else if (spanDays > 120) {
    granularity = 'month';
  }

  const duration = Math.max(3600_000, toMs - fromMs + 1);
  return {
    fromMs,
    toMs,
    fromIso: new Date(fromMs).toISOString(),
    toIso: new Date(toMs).toISOString(),
    granularity,
    prevFromMs: fromMs - duration,
    prevToMs: fromMs - 1,
  };
}

interface SessionAggregate {
  sessionId: string;
  visitorHash: string;
  ipHash: string;
  isNew: boolean;
  startTs: number;
  endTs: number;
  lastNavTs: number;
  navDurationMs: number;
  visibleMs: number;
  pageviews: number;
  events: number;
  businessEvents: number;
  entryPath: string;
  exitPath: string;
  channel: string;
  referrerHost: string;
  country: string;
  region: string;
  device: string;
  browser: string;
  os: string;
  durationSec: number;
  bounced: boolean;
}

function buildFilterWhere(
  siteId: string,
  fromMs: number,
  toMs: number,
  filters: AnalyticsFilters,
): { sql: string; params: SQLInputValue[] } {
  const clauses: string[] = ['site_id = ?', 'ts >= ?', 'ts <= ?'];
  const params: SQLInputValue[] = [siteId, fromMs, toMs];

  if (filters.path) {
    clauses.push('path = ?');
    params.push(filters.path);
  }
  if (filters.channel) {
    clauses.push('channel = ?');
    params.push(filters.channel);
  }
  if (filters.referrer) {
    if (filters.referrer === '(direct)' || filters.referrer === '(直接访问)' || filters.referrer === '直接输入网址访问') {
      clauses.push("referrer_host = ''");
    } else {
      clauses.push('referrer_host = ?');
      params.push(filters.referrer);
    }
  }
  if (filters.country) {
    clauses.push('country = ?');
    params.push(filters.country);
  }
  if (filters.region) {
    clauses.push('region = ?');
    params.push(filters.region);
  }
  if (filters.city) {
    clauses.push('city = ?');
    params.push(filters.city);
  }
  if (filters.device) {
    clauses.push('device = ?');
    params.push(filters.device);
  }
  if (filters.browser) {
    clauses.push('browser = ?');
    params.push(filters.browser);
  }
  if (filters.os) {
    clauses.push('os = ?');
    params.push(filters.os);
  }
  if (filters.utmSource) {
    clauses.push('utm_source = ?');
    params.push(filters.utmSource);
  }
  if (filters.utmMedium) {
    clauses.push('utm_medium = ?');
    params.push(filters.utmMedium);
  }
  if (filters.utmCampaign) {
    clauses.push('utm_campaign = ?');
    params.push(filters.utmCampaign);
  }
  if (filters.eventName) {
    clauses.push('event_name = ?');
    params.push(filters.eventName);
  }
  if (filters.visitorType === 'new') {
    clauses.push('is_new_visitor = 1');
  } else if (filters.visitorType === 'returning') {
    clauses.push('is_new_visitor = 0');
  }

  return { sql: clauses.join(' AND '), params };
}

const SESSION_INACTIVITY_MS = 30 * 60_000;
const PASSIVE_AUTO_EVENTS = new Set(['scroll', 'outbound', 'download']);

function summarizeSessions(rows: EventRow[], timezone = 'Asia/Shanghai'): {
  sessions: Map<string, SessionAggregate>;
  rowSessionIds: Map<string, string>;
  kpi: KpiSummary;
} {
  const sessions = new Map<string, SessionAggregate>();
  const rowSessionIds = new Map<string, string>();
  const visitorLatestSession = new Map<string, { sid: string; lastNavTs: number; dayKey: string; seq: number }>();
  const hasAnyPageview = rows.some((r) => r.event_type === 'pageview');

  let pv = 0;
  let revenue = 0;

  for (const r of rows) {
    if (r.event_type === 'vitals' || r.event_type === 'identify') continue;
    if (r.event_type === 'revenue') revenue += Number(r.revenue || 0);

    const isNav =
      r.event_type === 'pageview' ||
      r.event_type === 'revenue' ||
      (r.event_type === 'event' && !PASSIVE_AUTO_EVENTS.has(r.event_name || ''));
    const dayKey = formatCivilDate(r.ts, timezone);

    // Split virtual sessions if navigation inactivity exceeds 30m or crosses midnight (51.LA parity)
    let vState = visitorLatestSession.get(r.visitor_hash);
    if (!vState) {
      vState = { sid: r.session_id, lastNavTs: r.ts, dayKey, seq: 0 };
      visitorLatestSession.set(r.visitor_hash, vState);
    } else if (isNav && (r.ts - vState.lastNavTs > SESSION_INACTIVITY_MS || vState.dayKey !== dayKey)) {
      vState.seq++;
      vState.sid = `${r.session_id}#${vState.seq}`;
      vState.lastNavTs = r.ts;
      vState.dayKey = dayKey;
    }

    const effectiveSid = vState.sid;
    rowSessionIds.set(r.id, effectiveSid);

    let s = sessions.get(effectiveSid);
    if (!s) {
      s = {
        sessionId: effectiveSid,
        visitorHash: r.visitor_hash,
        ipHash: r.ip_hash,
        isNew: Boolean(r.is_new_visitor),
        startTs: r.ts,
        endTs: r.ts,
        lastNavTs: r.ts,
        navDurationMs: 0,
        visibleMs: 0,
        pageviews: 0,
        events: 0,
        businessEvents: 0,
        entryPath: r.path,
        exitPath: r.path,
        channel: r.channel,
        referrerHost: r.referrer_host,
        country: r.country,
        region: r.region,
        device: r.device,
        browser: r.browser,
        os: r.os,
        durationSec: 0,
        bounced: true,
      };
      sessions.set(effectiveSid, s);
    }

    if (r.is_new_visitor) s.isNew = true;

    if (r.event_type === 'pageview') {
      if (s.pageviews === 0) {
        s.startTs = r.ts;
        s.lastNavTs = r.ts;
        s.entryPath = r.path;
        s.channel = r.channel;
        s.referrerHost = r.referrer_host;
      } else if (r.ts >= s.lastNavTs) {
        s.navDurationMs += Math.min(SESSION_INACTIVITY_MS, r.ts - s.lastNavTs);
        s.lastNavTs = r.ts;
      }
      s.endTs = Math.max(s.endTs, r.ts);
      s.exitPath = r.path;
      pv++;
      s.pageviews++;
      vState.lastNavTs = Math.max(vState.lastNavTs, r.ts);
    } else if (r.event_type === 'heartbeat') {
      s.visibleMs += Number(r.visible_ms || 0);
    } else if (r.event_type === 'event') {
      s.events++;
      if (!PASSIVE_AUTO_EVENTS.has(r.event_name || '')) {
        s.businessEvents++;
        if (r.ts >= s.lastNavTs) {
          s.navDurationMs += Math.min(SESSION_INACTIVITY_MS, r.ts - s.lastNavTs);
          s.lastNavTs = r.ts;
        }
        s.endTs = Math.max(s.endTs, r.ts);
        vState.lastNavTs = Math.max(vState.lastNavTs, r.ts);
      }
    } else if (r.event_type === 'revenue') {
      s.businessEvents++;
      if (r.ts >= s.lastNavTs) {
        s.navDurationMs += Math.min(SESSION_INACTIVITY_MS, r.ts - s.lastNavTs);
        s.lastNavTs = r.ts;
      }
      s.endTs = Math.max(s.endTs, r.ts);
      vState.lastNavTs = Math.max(vState.lastNavTs, r.ts);
    }
  }

  const visitors = new Set<string>();
  const newVisitors = new Set<string>();
  const ips = new Set<string>();
  let totalDuration = 0;
  let bounces = 0;
  let activeSessions = 0;

  for (const [sid, s] of sessions.entries()) {
    // Exclude 0-pageview orphan vitals/scroll/heartbeat sessions when normal pageviews exist
    if (hasAnyPageview ? s.pageviews === 0 : s.pageviews === 0 && s.events === 0) {
      sessions.delete(sid);
      continue;
    }
    activeSessions++;
    visitors.add(s.visitorHash);
    if (s.isNew) newVisitors.add(s.visitorHash);
    if (s.ipHash) ips.add(s.ipHash);

    // 51.LA / webmaster standard: session duration = navigation span across pageviews/conversions (0s for 1-PV bounce)
    s.durationSec = Math.max(0, Math.round(s.navDurationMs / 1000));
    // 51.LA / webmaster standard: bounce = single-pageview session without explicit conversion event
    s.bounced = s.pageviews <= 1 && s.businessEvents === 0;
    totalDuration += s.durationSec;
    if (s.bounced) bounces++;
  }

  const uv = visitors.size;
  const newCount = newVisitors.size;
  return {
    sessions,
    rowSessionIds,
    kpi: {
      pv,
      uv,
      uniqueIps: ips.size,
      sessions: activeSessions,
      bounceRate: activeSessions > 0 ? Number((bounces / activeSessions).toFixed(4)) : 0,
      avgDuration: activeSessions > 0 ? Math.round(totalDuration / activeSessions) : 0,
      avgPagesPerSession: activeSessions > 0 ? Number((pv / activeSessions).toFixed(2)) : 0,
      conversions: 0,
      revenue: Number(revenue.toFixed(2)),
      newVisitors: newCount,
      returningVisitors: Math.max(0, uv - newCount),
    },
  };
}

function pctDelta(current: number, previous: number): number | null {
  if (!Number.isFinite(previous) || previous === 0) return current > 0 ? 100 : null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

function computeSeries(
  rows: EventRow[],
  sessions: Map<string, SessionAggregate>,
  bounds: { fromMs: number; toMs: number; granularity: Granularity },
  timezone: string,
  rowSessionIds?: Map<string, string>,
): TimeSeriesPoint[] {
  const now = Date.now();
  const hasAnyPageview = rows.some((r) => r.event_type === 'pageview');
  const buckets = new Map<
    string,
    {
      label: string;
      startMs: number;
      pv: number;
      visitors: Set<string>;
      newVisitors: Set<string>;
      ips: Set<string>;
      sessionIds: Set<string>;
      conversions: number;
    }
  >();

  // Pre-seed continuous time buckets for hour/day so chart has smooth zero-filled timeline
  const stepMs =
    bounds.granularity === 'hour'
      ? 3_600_000
      : bounds.granularity === 'day'
        ? 86_400_000
        : bounds.granularity === 'week'
          ? 7 * 86_400_000
          : 28 * 86_400_000;

  if (bounds.granularity === 'hour' || bounds.granularity === 'day') {
    for (let t = bounds.fromMs; t <= bounds.toMs && buckets.size < 400; t += stepMs) {
      const { bucket, label } = formatBucketKey(t, bounds.granularity, timezone);
      if (!buckets.has(bucket)) {
        buckets.set(bucket, {
          label,
          startMs: t,
          pv: 0,
          visitors: new Set(),
          newVisitors: new Set(),
          ips: new Set(),
          sessionIds: new Set(),
          conversions: 0,
        });
      }
    }
  }

  for (const r of rows) {
    if (r.event_type === 'vitals' || r.event_type === 'identify') continue;
    if (hasAnyPageview && r.event_type !== 'pageview') continue;
    const { bucket, label } = formatBucketKey(r.ts, bounds.granularity, timezone);
    let entry = buckets.get(bucket);
    if (!entry) {
      entry = {
        label,
        startMs: r.ts,
        pv: 0,
        visitors: new Set(),
        newVisitors: new Set(),
        ips: new Set(),
        sessionIds: new Set(),
        conversions: 0,
      };
      buckets.set(bucket, entry);
    }
    const sid = rowSessionIds?.get(r.id) ?? r.session_id;
    if (r.event_type === 'pageview') {
      entry.pv++;
      entry.visitors.add(r.visitor_hash);
      if (r.is_new_visitor) entry.newVisitors.add(r.visitor_hash);
      if (r.ip_hash) entry.ips.add(r.ip_hash);
      entry.sessionIds.add(sid);
    } else if (!hasAnyPageview && r.event_type === 'event') {
      entry.visitors.add(r.visitor_hash);
      if (r.ip_hash) entry.ips.add(r.ip_hash);
      entry.sessionIds.add(sid);
    }
  }

  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([bucket, item]) => {
      let bounces = 0;
      let dur = 0;
      for (const sid of item.sessionIds) {
        const s = sessions.get(sid);
        if (s) {
          if (s.bounced) bounces++;
          dur += s.durationSec;
        }
      }
      const sessCount = item.sessionIds.size;
      const isFuture = bounds.granularity === 'hour' && item.startMs > now && item.pv === 0;
      return {
        bucket,
        label: item.label,
        pv: item.pv,
        uv: item.visitors.size,
        uniqueIps: item.ips.size,
        sessions: sessCount,
        bounceRate: sessCount > 0 ? Number((bounces / sessCount).toFixed(4)) : 0,
        avgDuration: sessCount > 0 ? Math.round(dur / sessCount) : 0,
        conversions: item.conversions,
        newVisitors: item.newVisitors.size,
        ...(isFuture ? { isFuture: true } : {}),
      };
    });
}

function computeDimensionBreakdown(
  rows: EventRow[],
  sessions: Map<string, SessionAggregate>,
  extractor: (row: EventRow) => { key: string; label?: string; extra?: Record<string, string | number | null> } | null,
  limit = 50,
  rowSessionIds?: Map<string, string>,
  sortBy: 'pv' | 'uv' = 'pv',
): BreakdownItem[] {
  const groups = new Map<
    string,
    {
      label: string;
      pv: number;
      visitors: Set<string>;
      ips: Set<string>;
      sessionIds: Set<string>;
      entries: number;
      exits: number;
      extra?: Record<string, string | number | null>;
    }
  >();

  let totalPv = 0;
  const allVisitors = new Set<string>();
  for (const r of rows) {
    if (r.event_type !== 'pageview') continue;
    const hit = extractor(r);
    if (!hit || !hit.key) continue;
    totalPv++;
    allVisitors.add(r.visitor_hash);
    let g = groups.get(hit.key);
    if (!g) {
      g = {
        label: hit.label ?? hit.key,
        pv: 0,
        visitors: new Set(),
        ips: new Set(),
        sessionIds: new Set(),
        entries: 0,
        exits: 0,
        extra: hit.extra ? { ...hit.extra } : undefined,
      };
      groups.set(hit.key, g);
    } else if (hit.extra) {
      if (!g.extra) g.extra = {};
      for (const [ek, ev] of Object.entries(hit.extra)) {
        if (ev !== null && ev !== undefined && ev !== '' && !g.extra[ek]) {
          g.extra[ek] = ev;
        }
      }
    }
    g.pv++;
    g.visitors.add(r.visitor_hash);
    if (r.ip_hash) g.ips.add(r.ip_hash);
    g.sessionIds.add(rowSessionIds?.get(r.id) ?? r.session_id);
  }

  for (const s of sessions.values()) {
    const entryGroup = groups.get(s.entryPath);
    if (entryGroup) entryGroup.entries++;
    const exitGroup = groups.get(s.exitPath);
    if (exitGroup) exitGroup.exits++;
  }

  const totalUv = allVisitors.size;
  return [...groups.entries()]
    .sort(([, a], [, b]) =>
      sortBy === 'uv' ? b.visitors.size - a.visitors.size || b.pv - a.pv : b.pv - a.pv || b.visitors.size - a.visitors.size,
    )
    .slice(0, limit)
    .map(([key, g]) => {
      let bounces = 0;
      let dur = 0;
      for (const sid of g.sessionIds) {
        const s = sessions.get(sid);
        if (s) {
          if (s.bounced) bounces++;
          dur += s.durationSec;
        }
      }
      const sessCount = g.sessionIds.size;
      const uvCount = g.visitors.size;
      return {
        key,
        label: g.label,
        pv: g.pv,
        uv: uvCount,
        uniqueIps: g.ips.size,
        sessions: sessCount,
        bounceRate: sessCount > 0 ? Number((bounces / sessCount).toFixed(4)) : 0,
        avgDuration: sessCount > 0 ? Math.round(dur / sessCount) : 0,
        share: totalPv > 0 ? Number(((g.pv / totalPv) * 100).toFixed(1)) : 0,
        uvShare: totalUv > 0 ? Number(((uvCount / totalUv) * 100).toFixed(1)) : 0,
        entries: g.entries,
        exits: g.exits,
        exitRate: g.pv > 0 ? Number(((g.exits / g.pv) * 100).toFixed(1)) : 0,
        extra: g.extra,
      };
    });
}

function generateLocalInsights(
  totals: KpiSummary,
  delta: KpiDelta | null,
  topSources: BreakdownItem[],
  topPages: BreakdownItem[],
  devices: BreakdownItem[],
): LocalInsight[] {
  const insights: LocalInsight[] = [];

  if (totals.pv === 0) {
    insights.push({
      id: 'empty',
      tone: 'neutral',
      title: '当前时间范围尚未捕获访问',
      detail: '确认站点已嵌入追踪代码，或尝试切换更大的日期区间查看历史趋势。',
      targetPage: 'settings',
    });
    return insights;
  }

  if (delta?.pv !== null && delta?.pv !== undefined) {
    if (delta.pv >= 15) {
      insights.push({
        id: 'growth-spike',
        tone: 'positive',
        title: `流量较上期增长 ${delta.pv}%`,
        detail: `本期累计 ${totals.pv.toLocaleString()} 次浏览、${totals.uv.toLocaleString()} 位独立访客，访问动能强劲。`,
        metric: `+${delta.pv}%`,
        targetPage: 'traffic',
      });
    } else if (delta.pv <= -15) {
      insights.push({
        id: 'growth-drop',
        tone: 'warning',
        title: `流量较上期回落 ${Math.abs(delta.pv)}%`,
        detail: '建议检查核心自然搜索入口页面与推广渠道变动，排查是否存在外链或索引波动。',
        metric: `${delta.pv}%`,
        targetPage: 'acquisition',
      });
    }
  }

  if (topSources[0]) {
    insights.push({
      id: 'lead-source',
      tone: 'neutral',
      title: `「${topSources[0].label}」贡献了 ${topSources[0].share}% 流量`,
      detail: `共带来 ${topSources[0].pv.toLocaleString()} 次浏览（${topSources[0].uv.toLocaleString()} 访客），是当前最主要的获客来源。`,
      metric: `${topSources[0].share}%`,
      targetPage: 'acquisition',
    });
  }

  const aiSource = topSources.find((s) => s.key === 'ai');
  if (aiSource && aiSource.pv > 0) {
    insights.push({
      id: 'ai-traffic',
      tone: 'positive',
      title: `检测到 AI 搜索引擎引流 (${aiSource.share}%)`,
      detail: `来自 ChatGPT / Perplexity / DeepSeek 等 AI 助手的推荐流量达 ${aiSource.pv.toLocaleString()} 次浏览。`,
      metric: `${aiSource.pv} PV`,
      targetPage: 'acquisition',
    });
  }

  const highBouncePage = topPages.find((p) => p.pv >= 10 && p.bounceRate >= 0.72);
  if (highBouncePage) {
    insights.push({
      id: 'bounce-alert',
      tone: 'warning',
      title: `热门页 ${highBouncePage.key} 跳出率偏高 (${Math.round(highBouncePage.bounceRate * 100)}%)`,
      detail: '建议优化首屏加载速度与内容引导链接，降低访客单页离开率。',
      metric: `${Math.round(highBouncePage.bounceRate * 100)}%`,
      targetPage: 'content',
    });
  }

  const mobile = devices.find((d) => d.key === 'mobile');
  if (mobile && mobile.share >= 50) {
    insights.push({
      id: 'mobile-first',
      tone: 'neutral',
      title: `移动端访问占比达到 ${mobile.share}%`,
      detail: '半数以上访客通过手机访问，建议持续关注移动端 Core Web Vitals 体验。',
      metric: `${mobile.share}%`,
      targetPage: 'audience',
    });
  }

  return insights.slice(0, 4);
}

const CHANNEL_LABELS: Record<string, string> = {
  direct: '直接访问',
  search: '搜索引擎',
  ai: 'AI 助手推荐',
  social: '社交媒体',
  referral: '外部链接',
  paid: '付费推广',
};

const DEVICE_LABELS: Record<string, string> = {
  desktop: '电脑端',
  mobile: '移动端',
  tablet: '平板',
  other: '其他',
};

export class AnalyticsService {
  private readonly conversions: ConversionService;

  constructor(private readonly db: BaizeDatabase) {
    this.conversions = new ConversionService(db);
  }

  queryEvents(
    siteId: string,
    fromMs: number,
    toMs: number,
    filters: AnalyticsFilters = {},
  ): EventRow[] {
    const { sql, params } = buildFilterWhere(siteId, fromMs, toMs, filters);
    return this.db.all<EventRow>(
      `SELECT * FROM events WHERE ${sql} ORDER BY ts ASC`,
      ...params,
    );
  }

  getActiveVisitorCount(siteId: string, windowMs = 15 * 60_000, filters: AnalyticsFilters = {}): number {
    const now = Date.now();
    const cutoff = now - windowMs;
    const { sql, params } = buildFilterWhere(siteId, cutoff, now, filters);
    const row = this.db.get<{ cnt: number }>(
      `SELECT COUNT(DISTINCT visitor_hash) AS cnt
       FROM events
       WHERE ${sql} AND event_type = 'pageview'`,
      ...params,
    );
    return row?.cnt ?? 0;
  }

  getTodayPulse(siteId: string, timezone: string, filters: AnalyticsFilters = {}): TodayPulseSummary {
    const now = Date.now();
    const todayStr = formatCivilDate(now, timezone);
    const yDate = new Date(`${todayStr}T12:00:00Z`);
    yDate.setUTCDate(yDate.getUTCDate() - 1);
    const yesterdayStr = yDate.toISOString().slice(0, 10);

    const todayStart = civilTimeToUtcMs(todayStr, 0, 0, 0, 0, timezone);
    const todayEnd = civilTimeToUtcMs(todayStr, 23, 59, 59, 999, timezone);
    const elapsedMs = Math.max(60_000, Math.min(now - todayStart, todayEnd - todayStart));
    const yesterdayStart = civilTimeToUtcMs(yesterdayStr, 0, 0, 0, 0, timezone);
    const yesterdaySameTime = yesterdayStart + elapsedMs;
    const yesterdayEnd = civilTimeToUtcMs(yesterdayStr, 23, 59, 59, 999, timezone);

    const rows48h = this.queryEvents(siteId, yesterdayStart, now, filters);
    const todayRows: EventRow[] = [];
    const yFullRows: EventRow[] = [];
    const ySameRows: EventRow[] = [];
    for (const r of rows48h) {
      if (r.ts >= todayStart && r.ts <= now) {
        todayRows.push(r);
      } else if (r.ts >= yesterdayStart && r.ts <= yesterdayEnd) {
        yFullRows.push(r);
        if (r.ts <= yesterdaySameTime) ySameRows.push(r);
      }
    }

    const todayKpi = summarizeSessions(todayRows, timezone).kpi;
    const yFullKpi = summarizeSessions(yFullRows, timezone).kpi;
    const ySameKpi = summarizeSessions(ySameRows, timezone).kpi;

    const progressRatio = Math.min(1, Math.max(0.04, elapsedMs / 86_400_000));
    const forecastMetric = (todayVal: number, ySameVal: number, yFullVal: number): number => {
      let linear = Math.round(todayVal / progressRatio);
      if (ySameVal >= 5 && yFullVal > ySameVal) {
        const curve = Math.round(yFullVal * (todayVal / ySameVal));
        linear = Math.round(curve * 0.7 + linear * 0.3);
      }
      return Math.max(todayVal, linear);
    };

    const forecastPv = forecastMetric(todayKpi.pv, ySameKpi.pv, yFullKpi.pv);
    const forecastUv = forecastMetric(todayKpi.uv, ySameKpi.uv, yFullKpi.uv);
    const forecastIp = forecastMetric(todayKpi.uniqueIps, ySameKpi.uniqueIps, yFullKpi.uniqueIps);
    const forecastSessions = Math.max(
      forecastUv,
      forecastMetric(todayKpi.sessions, ySameKpi.sessions, yFullKpi.sessions),
    );

    const toPeriodRow = (k: KpiSummary, includeRates: boolean): OverviewPeriodRow => ({
      ip: k.uniqueIps,
      pv: k.pv,
      uv: k.uv,
      sessions: k.sessions,
      bounceRate: includeRates ? k.bounceRate : null,
      avgDuration: includeRates ? k.avgDuration : null,
      newVisitors: k.newVisitors,
      returningVisitors: k.returningVisitors,
    });

    return {
      todayPv: todayKpi.pv,
      todayUv: todayKpi.uv,
      todayIps: todayKpi.uniqueIps,
      yesterdaySameTimePv: ySameKpi.pv,
      yesterdaySameTimeUv: ySameKpi.uv,
      yesterdayFullPv: yFullKpi.pv,
      forecastTodayPv: forecastPv,
      deltaVsYesterdaySameTime: pctDelta(todayKpi.pv, ySameKpi.pv),
      progressPercent: Math.round(progressRatio * 100),
      today: toPeriodRow(todayKpi, true),
      yesterday: toPeriodRow(yFullKpi, true),
      forecast: {
        ip: forecastIp,
        pv: forecastPv,
        uv: forecastUv,
        sessions: forecastSessions,
        bounceRate: null,
        avgDuration: null,
      },
      yesterdaySameTime: toPeriodRow(ySameKpi, false),
    };
  }

  listAnnotations(siteId: string, fromDate?: string, toDate?: string): SiteAnnotation[] {
    const rows =
      fromDate && toDate
        ? this.db.all<{
            id: string;
            site_id: string;
            date: string;
            title: string;
            category: SiteAnnotation['category'];
            created_at: number;
          }>(
            'SELECT * FROM annotations WHERE site_id = ? AND date >= ? AND date <= ? ORDER BY date ASC',
            siteId, fromDate, toDate,
          )
        : this.db.all<{
            id: string;
            site_id: string;
            date: string;
            title: string;
            category: SiteAnnotation['category'];
            created_at: number;
          }>('SELECT * FROM annotations WHERE site_id = ? ORDER BY date DESC LIMIT 60', siteId);

    return rows.map((r) => ({
      id: r.id,
      siteId: r.site_id,
      date: r.date,
      title: r.title,
      category: r.category,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  getPageDetail(
    siteId: string,
    timezone: string,
    path: string,
    bounds: DateRangeBounds,
    filters: AnalyticsFilters = {},
  ): PageDetailResponse {
    const scopedFilters: AnalyticsFilters = { ...filters, path };
    const rows = this.queryEvents(siteId, bounds.fromMs, bounds.toMs, scopedFilters);
    const { sessions, rowSessionIds, kpi } = summarizeSessions(rows, timezone);
    const series = computeSeries(rows, sessions, bounds, timezone, rowSessionIds);

    const allSessions = [...sessions.values()];
    const entries = allSessions.filter((s) => s.entryPath === path).length;
    const exits = allSessions.filter((s) => s.exitPath === path).length;

    const topSources = computeDimensionBreakdown(
      rows,
      sessions,
      (r) => ({ key: r.referrer_host || r.channel, label: r.referrer_host || (CHANNEL_LABELS[r.channel] ?? r.channel) }),
      8,
      rowSessionIds,
    );
    const topRegions = computeDimensionBreakdown(
      rows,
      sessions,
      (r) => (r.region && r.region !== 'Unknown' ? { key: r.region } : { key: r.country }),
      8,
      rowSessionIds,
    );
    const devices = computeDimensionBreakdown(
      rows,
      sessions,
      (r) => ({ key: r.device, label: DEVICE_LABELS[r.device] ?? r.device }),
      4,
      rowSessionIds,
    );

    const vitalsAll = this.getVitals(siteId, bounds, scopedFilters);
    const p75Of = (m: VitalMetricSummary['metric']) =>
      vitalsAll.summary.find((v) => v.metric === m)?.p75 ?? null;

    return {
      path,
      from: bounds.fromIso,
      to: bounds.toIso,
      totals: {
        pv: kpi.pv,
        uv: kpi.uv,
        sessions: kpi.sessions,
        bounceRate: kpi.bounceRate,
        avgDuration: kpi.avgDuration,
        entries,
        exits,
      },
      series,
      topSources,
      topRegions,
      devices,
      vitals: {
        lcp: p75Of('LCP'),
        inp: p75Of('INP'),
        cls: p75Of('CLS'),
        ttfb: p75Of('TTFB'),
        fcp: p75Of('FCP'),
      },
    };
  }

  getStorageUsage(siteId: string, dbPath: string, retentionDays: number): StorageUsageResponse {
    const ev = this.db.get<{ cnt: number; min_ts: number | null; max_ts: number | null }>(
      'SELECT COUNT(*) AS cnt, MIN(ts) AS min_ts, MAX(ts) AS max_ts FROM events WHERE site_id = ?',
      siteId,
    );
    const bots = this.db.get<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM bot_hits WHERE site_id = ?',
      siteId,
    );
    let dbSizeBytes = 0;
    if (dbPath !== ':memory:') {
      try {
        dbSizeBytes = statSync(dbPath).size;
      } catch {}
    }
    return {
      totalEvents: Number(ev?.cnt ?? 0),
      totalBotHits: Number(bots?.cnt ?? 0),
      dbSizeBytes,
      oldestEventAt: ev?.min_ts ? new Date(ev.min_ts).toISOString() : null,
      newestEventAt: ev?.max_ts ? new Date(ev.max_ts).toISOString() : null,
      retentionDays,
    };
  }

  getOverview(
    siteId: string,
    timezone: string,
    bounds: DateRangeBounds,
    filters: AnalyticsFilters = {},
    compare = true,
  ): OverviewResponse {
    const currentRows = this.queryEvents(siteId, bounds.fromMs, bounds.toMs, filters);
    const { sessions, rowSessionIds, kpi } = summarizeSessions(currentRows, timezone);
    const goals = this.conversions.evaluateGoals(siteId, currentRows, kpi.sessions);
    kpi.conversions = goals.reduce((acc, g) => acc + g.conversions, 0);

    const series = computeSeries(currentRows, sessions, bounds, timezone, rowSessionIds);

    const fromCivil = formatCivilDate(bounds.fromMs, timezone);
    const toCivil = formatCivilDate(bounds.toMs, timezone);
    const todayCivil = formatCivilDate(Date.now(), timezone);
    const isSingleToday = fromCivil === todayCivil && toCivil === todayCivil;

    let previousTotals: KpiSummary | null = null;
    let delta: KpiDelta | null = null;
    let previousSeries: TimeSeriesPoint[] | null = null;

    if (compare) {
      const prevRows = this.queryEvents(siteId, bounds.prevFromMs, bounds.prevToMs, filters);
      const prev = summarizeSessions(prevRows, timezone);
      const prevGoals = this.conversions.evaluateGoals(siteId, prevRows, prev.kpi.sessions);
      prev.kpi.conversions = prevGoals.reduce((acc, g) => acc + g.conversions, 0);
      previousTotals = prev.kpi;
      previousSeries = computeSeries(
        prevRows,
        prev.sessions,
        { fromMs: bounds.prevFromMs, toMs: bounds.prevToMs, granularity: bounds.granularity },
        timezone,
        prev.rowSessionIds,
      );

      // When viewing Today, compare KPI delta against Yesterday Same Time rather than full 24h yesterday
      let deltaBaseKpi = prev.kpi;
      if (isSingleToday) {
        const elapsed = Math.max(60_000, Date.now() - bounds.fromMs);
        const prevSameCutoff = bounds.prevFromMs + elapsed;
        const prevSameRows = prevRows.filter((r) => r.ts <= prevSameCutoff);
        deltaBaseKpi = summarizeSessions(prevSameRows, timezone).kpi;
      }

      delta = {
        pv: pctDelta(kpi.pv, deltaBaseKpi.pv),
        uv: pctDelta(kpi.uv, deltaBaseKpi.uv),
        uniqueIps: pctDelta(kpi.uniqueIps, deltaBaseKpi.uniqueIps),
        sessions: pctDelta(kpi.sessions, deltaBaseKpi.sessions),
        bounceRate: pctDelta(kpi.bounceRate, deltaBaseKpi.bounceRate),
        avgDuration: pctDelta(kpi.avgDuration, deltaBaseKpi.avgDuration),
        conversions: pctDelta(kpi.conversions, deltaBaseKpi.conversions),
        revenue: pctDelta(kpi.revenue, deltaBaseKpi.revenue),
      };
    }

    // Build path -> latest non-empty page title lookup in memory (zero extra SQL queries)
    const pageTitleByPath = new Map<string, string>();
    for (const r of currentRows) {
      if (r.event_type === 'pageview' && r.path && r.title && r.title.trim()) {
        pageTitleByPath.set(r.path, r.title.trim());
      }
    }

    const buildSessionEndpointBreakdown = (kind: 'entry' | 'exit', limit = 200): BreakdownItem[] => {
      const map = new Map<string, { sessions: SessionAggregate[]; visitors: Set<string>; ips: Set<string> }>();
      let total = 0;
      for (const s of sessions.values()) {
        if (s.pageviews === 0) continue;
        const key = kind === 'entry' ? s.entryPath : s.exitPath;
        total++;
        const g = map.get(key) ?? { sessions: [], visitors: new Set(), ips: new Set() };
        g.sessions.push(s);
        g.visitors.add(s.visitorHash);
        if (s.ipHash) g.ips.add(s.ipHash);
        map.set(key, g);
      }
      return [...map.entries()]
        .sort(([, a], [, b]) => b.sessions.length - a.sessions.length)
        .slice(0, limit)
        .map(([key, g]) => {
          const cnt = g.sessions.length;
          const bounces = g.sessions.filter((s) => s.bounced).length;
          const dur = g.sessions.reduce((acc, s) => acc + s.durationSec, 0);
          const title = pageTitleByPath.get(key);
          return {
            key,
            label: key,
            pv: g.sessions.reduce((acc, s) => acc + s.pageviews, 0),
            uv: g.visitors.size,
            uniqueIps: g.ips.size,
            sessions: cnt,
            bounceRate: cnt > 0 ? Number((bounces / cnt).toFixed(4)) : 0,
            avgDuration: cnt > 0 ? Math.round(dur / cnt) : 0,
            share: total > 0 ? Number(((cnt / total) * 100).toFixed(1)) : 0,
            entries: kind === 'entry' ? cnt : undefined,
            exits: kind === 'exit' ? cnt : undefined,
            extra: title ? { title } : undefined,
          };
        });
    };

    const topPages = computeDimensionBreakdown(
      currentRows,
      sessions,
      (r) => ({ key: r.path, extra: r.title ? { title: r.title.trim() } : undefined }),
      200,
      rowSessionIds,
    );
    const entryPages = buildSessionEndpointBreakdown('entry', 200);
    const exitPages = buildSessionEndpointBreakdown('exit', 200);

    const dirRules = this.db.all<{ name: string; prefix: string }>(
      'SELECT name, prefix FROM directory_rules WHERE site_id = ? ORDER BY length(prefix) DESC',
      siteId,
    );
    const directories = computeDimensionBreakdown(
      currentRows,
      sessions,
      (r) => {
        const matched = dirRules.find((rule) => r.path.startsWith(rule.prefix));
        if (matched) return { key: matched.prefix, label: matched.name };
        const seg = r.path.split('/').filter(Boolean)[0];
        const prefix = seg ? `/${seg}` : '/';
        return { key: prefix, label: seg ? `/${seg}` : '首页 (/)' };
      },
      50,
      rowSessionIds,
    );

    const topReferrers = computeDimensionBreakdown(
      currentRows,
      sessions,
      (r) => ({
        key: r.referrer_host || '(direct)',
        label: r.referrer_host || '直接输入网址访问',
        extra: { channel: r.channel, engine: r.search_engine },
      }),
      200,
      rowSessionIds,
      'uv',
    );
    const topSources = computeDimensionBreakdown(
      currentRows,
      sessions,
      (r) => ({ key: r.channel, label: CHANNEL_LABELS[r.channel] ?? r.channel }),
      12,
      rowSessionIds,
      'uv',
    );
    const searchEngines = computeDimensionBreakdown(
      currentRows,
      sessions,
      (r) =>
        r.search_engine && r.channel === 'search'
          ? { key: r.search_engine, label: r.search_engine, extra: { host: r.referrer_host } }
          : null,
      30,
      rowSessionIds,
      'uv',
    );
    const aiSources = computeDimensionBreakdown(
      currentRows,
      sessions,
      (r) =>
        r.channel === 'ai'
          ? {
              key: r.search_engine || r.referrer_host || 'AI 助手',
              label: r.search_engine || r.referrer_host || 'AI 助手',
              extra: { host: r.referrer_host, channel: 'ai' },
            }
          : null,
      30,
      rowSessionIds,
      'uv',
    );
    const topCountries = computeDimensionBreakdown(
      currentRows,
      sessions,
      (r) => ({ key: r.country }),
      50,
      rowSessionIds,
      'uv',
    );
    const topRegions = computeDimensionBreakdown(
      currentRows,
      sessions,
      (r) => (r.region && r.region !== 'Unknown' ? { key: r.region, extra: { country: r.country } } : null),
      100,
      rowSessionIds,
      'uv',
    );
    const topCities = computeDimensionBreakdown(
      currentRows,
      sessions,
      (r) =>
        r.city && r.city !== 'Unknown'
          ? { key: r.city, extra: { region: r.region, country: r.country } }
          : null,
      80,
      rowSessionIds,
      'uv',
    );
    const devices = computeDimensionBreakdown(
      currentRows,
      sessions,
      (r) => ({ key: r.device, label: DEVICE_LABELS[r.device] ?? r.device }),
      6,
      rowSessionIds,
      'uv',
    );
    const browsers = computeDimensionBreakdown(
      currentRows,
      sessions,
      (r) => ({ key: r.browser }),
      20,
      rowSessionIds,
      'uv',
    );
    const operatingSystems = computeDimensionBreakdown(
      currentRows,
      sessions,
      (r) => ({ key: r.os }),
      20,
      rowSessionIds,
      'uv',
    );

    return {
      from: bounds.fromIso,
      to: bounds.toIso,
      granularity: bounds.granularity,
      totals: kpi,
      previousTotals,
      delta,
      series,
      previousSeries,
      activeVisitors: this.getActiveVisitorCount(siteId, 15 * 60_000, filters),
      todayPulse: this.getTodayPulse(siteId, timezone, filters),
      annotations: this.listAnnotations(siteId, fromCivil, toCivil),
      topPages,
      entryPages,
      exitPages,
      directories,
      topReferrers,
      topSources,
      searchEngines,
      aiSources,
      topCountries,
      topRegions,
      topCities,
      devices,
      browsers,
      operatingSystems,
      goals,
      insights: generateLocalInsights(kpi, delta, topSources, topPages, devices),
    };
  }

  getRealtime(siteId: string, timezone: string): RealtimeResponse {
    const now = Date.now();
    const thirtyMinAgo = now - 30 * 60_000;
    const fifteenMinAgo = now - 15 * 60_000;
    const fiveMinAgo = now - 5 * 60_000;

    const rows = this.db.all<EventRow>(
      'SELECT * FROM events WHERE site_id = ? AND ts >= ? ORDER BY ts DESC LIMIT 2000',
      siteId,
      thirtyMinAgo,
    );

    const active5 = new Set<string>();
    const active15 = new Set<string>();
    let pv30 = 0;

    const minuteMap = new Map<string, { label: string; pv: number; visitors: Set<string> }>();
    for (let i = 29; i >= 0; i--) {
      const t = now - i * 60_000;
      const d = new Date(t);
      const label = new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(d);
      const key = String(Math.floor(t / 60_000));
      minuteMap.set(key, { label, pv: 0, visitors: new Set() });
    }

    const pageMap = new Map<string, { visitors: Set<string>; pv: number }>();
    const sourceMap = new Map<string, { channel: string; referrer: string; visitors: Set<string> }>();
    const geoMap = new Map<string, { country: string; region: string; visitors: Set<string> }>();

    for (const r of rows) {
      if (r.event_type === 'vitals' || r.event_type === 'identify') continue;
      if (r.ts >= fiveMinAgo) active5.add(r.visitor_hash);
      if (r.ts >= fifteenMinAgo) {
        active15.add(r.visitor_hash);

        const p = pageMap.get(r.path) ?? { visitors: new Set(), pv: 0 };
        p.visitors.add(r.visitor_hash);
        if (r.event_type === 'pageview') p.pv++;
        pageMap.set(r.path, p);

        const srcKey = `${r.channel}|${r.referrer_host || 'Direct'}`;
        const src = sourceMap.get(srcKey) ?? {
          channel: r.channel,
          referrer: r.referrer_host || (CHANNEL_LABELS[r.channel] ?? '直接访问'),
          visitors: new Set(),
        };
        src.visitors.add(r.visitor_hash);
        sourceMap.set(srcKey, src);

        const gKey = `${r.country}|${r.region}`;
        const g = geoMap.get(gKey) ?? { country: r.country, region: r.region, visitors: new Set() };
        g.visitors.add(r.visitor_hash);
        geoMap.set(gKey, g);
      }

      if (r.event_type === 'pageview') {
        pv30++;
        const mKey = String(Math.floor(r.ts / 60_000));
        const bucket = minuteMap.get(mKey);
        if (bucket) {
          bucket.pv++;
          bucket.visitors.add(r.visitor_hash);
        }
      }
    }

    return {
      activeVisitors5m: active5.size,
      activeVisitors15m: active15.size,
      pageviews30m: pv30,
      minuteBuckets: [...minuteMap.entries()].map(([minute, b]) => ({
        minute,
        label: b.label,
        pv: b.pv,
        uv: b.visitors.size,
      })),
      activePages: [...pageMap.entries()]
        .map(([path, v]) => ({ path, visitors: v.visitors.size, pv: v.pv }))
        .sort((a, b) => b.visitors - a.visitors)
        .slice(0, 12),
      activeSources: [...sourceMap.values()]
        .map((s) => ({ channel: s.channel, referrer: s.referrer, visitors: s.visitors.size }))
        .sort((a, b) => b.visitors - a.visitors)
        .slice(0, 10),
      activeCountries: [...geoMap.values()]
        .map((g) => ({ country: g.country, region: g.region, visitors: g.visitors.size }))
        .sort((a, b) => b.visitors - a.visitors)
        .slice(0, 10),
      recentEvents: rows
        .filter((r) => r.event_type === 'pageview' || r.event_type === 'event' || r.event_type === 'revenue')
        .slice(0, 40)
        .map((r) => ({
          id: r.id,
          ts: r.ts,
          eventType: r.event_type,
          eventName: r.event_name,
          path: r.path,
          title: r.title,
          channel: r.channel,
          referrerHost: r.referrer_host,
          country: r.country,
          region: r.region,
          city: r.city,
          device: r.device,
          browser: r.browser,
          os: r.os,
          visitorHash: r.visitor_hash.slice(0, 10),
        })),
    };
  }

  getBreakdown(
    siteId: string,
    dimension: string,
    bounds: DateRangeBounds,
    filters: AnalyticsFilters = {},
    limit = 100,
  ): BreakdownItem[] {
    const rows = this.queryEvents(siteId, bounds.fromMs, bounds.toMs, filters);
    const { sessions, rowSessionIds } = summarizeSessions(rows);

    if (dimension === 'directory') {
      const rules = this.db.all<{ name: string; prefix: string }>(
        'SELECT name, prefix FROM directory_rules WHERE site_id = ? ORDER BY length(prefix) DESC',
        siteId,
      );
      return computeDimensionBreakdown(
        rows,
        sessions,
        (r) => {
          const matched = rules.find((rule) => r.path.startsWith(rule.prefix));
          if (matched) return { key: matched.prefix, label: matched.name };
          const seg = r.path.split('/').filter(Boolean)[0];
          const prefix = seg ? `/${seg}` : '/';
          return { key: prefix, label: seg ? `/${seg}` : '首页 (/)' };
        },
        limit,
      );
    }

    if (dimension === 'download' || dimension === 'outbound') {
      const map = new Map<string, { pv: number; visitors: Set<string>; sessionIds: Set<string> }>();
      let total = 0;
      for (const r of rows) {
        if (r.event_type !== 'event' || r.event_name !== dimension) continue;
        let url = r.path;
        try {
          const props = JSON.parse(r.props_json || '{}') as Record<string, string>;
          url = props.url || props.file || r.path;
        } catch {}
        total++;
        const g = map.get(url) ?? { pv: 0, visitors: new Set(), sessionIds: new Set() };
        g.pv++;
        g.visitors.add(r.visitor_hash);
        g.sessionIds.add(r.session_id);
        map.set(url, g);
      }
      return [...map.entries()]
        .sort(([, a], [, b]) => b.pv - a.pv)
        .slice(0, limit)
        .map(([key, g]) => ({
          key,
          label: key,
          pv: g.pv,
          uv: g.visitors.size,
          uniqueIps: g.visitors.size,
          sessions: g.sessionIds.size,
          bounceRate: 0,
          avgDuration: 0,
          share: total > 0 ? Number(((g.pv / total) * 100).toFixed(1)) : 0,
        }));
    }

    if (dimension === 'notFound') {
      return computeDimensionBreakdown(
        rows,
        sessions,
        (r) => {
          try {
            const props = JSON.parse(r.props_json || '{}') as Record<string, unknown>;
            if (props.status === 404 || /404/i.test(r.path)) return { key: r.path };
          } catch {}
          return null;
        },
        limit,
      );
    }

    if (dimension === 'entry' || dimension === 'exit') {
      const map = new Map<string, { sessions: SessionAggregate[]; visitors: Set<string>; ips: Set<string> }>();
      let total = 0;
      for (const s of sessions.values()) {
        if (s.pageviews === 0) continue;
        const key = dimension === 'entry' ? s.entryPath : s.exitPath;
        total++;
        const g = map.get(key) ?? { sessions: [], visitors: new Set(), ips: new Set() };
        g.sessions.push(s);
        g.visitors.add(s.visitorHash);
        if (s.ipHash) g.ips.add(s.ipHash);
        map.set(key, g);
      }
      return [...map.entries()]
        .sort(([, a], [, b]) => b.sessions.length - a.sessions.length)
        .slice(0, limit)
        .map(([key, g]) => {
          const cnt = g.sessions.length;
          const bounces = g.sessions.filter((s) => s.bounced).length;
          const dur = g.sessions.reduce((acc, s) => acc + s.durationSec, 0);
          return {
            key,
            label: key,
            pv: g.sessions.reduce((acc, s) => acc + s.pageviews, 0),
            uv: g.visitors.size,
            uniqueIps: g.ips.size,
            sessions: cnt,
            bounceRate: cnt > 0 ? Number((bounces / cnt).toFixed(4)) : 0,
            avgDuration: cnt > 0 ? Math.round(dur / cnt) : 0,
            share: total > 0 ? Number(((cnt / total) * 100).toFixed(1)) : 0,
            entries: dimension === 'entry' ? cnt : undefined,
            exits: dimension === 'exit' ? cnt : undefined,
          };
        });
    }

    if (dimension === 'depth' || dimension === 'duration') {
      const buckets =
        dimension === 'depth'
          ? [
              { key: '1', label: '1 页', test: (s: SessionAggregate) => s.pageviews <= 1 },
              { key: '2', label: '2 页', test: (s: SessionAggregate) => s.pageviews === 2 },
              { key: '3-4', label: '3–4 页', test: (s: SessionAggregate) => s.pageviews >= 3 && s.pageviews <= 4 },
              { key: '5-9', label: '5–9 页', test: (s: SessionAggregate) => s.pageviews >= 5 && s.pageviews <= 9 },
              { key: '10+', label: '10+ 页', test: (s: SessionAggregate) => s.pageviews >= 10 },
            ]
          : [
              { key: '0-10s', label: '0–10 秒', test: (s: SessionAggregate) => s.durationSec < 10 },
              { key: '10-30s', label: '10–30 秒', test: (s: SessionAggregate) => s.durationSec >= 10 && s.durationSec < 30 },
              { key: '30-60s', label: '30–60 秒', test: (s: SessionAggregate) => s.durationSec >= 30 && s.durationSec < 60 },
              { key: '1-3m', label: '1–3 分钟', test: (s: SessionAggregate) => s.durationSec >= 60 && s.durationSec < 180 },
              { key: '3-10m', label: '3–10 分钟', test: (s: SessionAggregate) => s.durationSec >= 180 && s.durationSec < 600 },
              { key: '10m+', label: '10 分钟以上', test: (s: SessionAggregate) => s.durationSec >= 600 },
            ];
      const all = [...sessions.values()].filter((s) => s.pageviews > 0);
      const total = all.length;
      return buckets.map((b) => {
        const matched = all.filter(b.test);
        return {
          key: b.key,
          label: b.label,
          pv: matched.reduce((acc, s) => acc + s.pageviews, 0),
          uv: new Set(matched.map((s) => s.visitorHash)).size,
          uniqueIps: new Set(matched.map((s) => s.ipHash)).size,
          sessions: matched.length,
          bounceRate: matched.length ? Number((matched.filter((s) => s.bounced).length / matched.length).toFixed(4)) : 0,
          avgDuration: matched.length ? Math.round(matched.reduce((acc, s) => acc + s.durationSec, 0) / matched.length) : 0,
          share: total > 0 ? Number(((matched.length / total) * 100).toFixed(1)) : 0,
        };
      });
    }

    const extractors: Record<string, (r: EventRow) => { key: string; label?: string; extra?: Record<string, string | number | null> } | null> = {
      channel: (r) => ({ key: r.channel, label: CHANNEL_LABELS[r.channel] ?? r.channel }),
      referrer: (r) => ({ key: r.referrer_host || '(直接访问)', label: r.referrer_host || '直接访问', extra: { channel: r.channel } }),
      searchEngine: (r) => (r.search_engine ? { key: r.search_engine, label: r.search_engine, extra: { channel: r.channel } } : null),
      utm_source: (r) => (r.utm_source ? { key: r.utm_source } : null),
      utm_medium: (r) => (r.utm_medium ? { key: r.utm_medium } : null),
      utm_campaign: (r) => (r.utm_campaign ? { key: r.utm_campaign, extra: { source: r.utm_source, medium: r.utm_medium } } : null),
      page: (r) => ({ key: r.path, label: r.path, extra: r.title ? { title: r.title.trim() } : undefined }),
      country: (r) => ({ key: r.country }),
      region: (r) => (r.region && r.region !== 'Unknown' ? { key: r.region, extra: { country: r.country } } : null),
      city: (r) => (r.city && r.city !== 'Unknown' ? { key: r.city, extra: { region: r.region, country: r.country } } : null),
      isp: (r) => (r.isp && r.isp !== 'Unknown' ? { key: r.isp } : null),
      ip: (r) => (r.masked_ip ? { key: r.masked_ip, extra: { country: r.country, region: r.region, city: r.city, isp: r.isp } } : null),
      device: (r) => ({ key: r.device, label: DEVICE_LABELS[r.device] ?? r.device }),
      browser: (r) => ({ key: r.browser }),
      os: (r) => ({ key: r.os }),
      screen: (r) => (r.screen ? { key: r.screen } : null),
      language: (r) => (r.language ? { key: r.language } : null),
      visitorType: (r) => ({
        key: r.is_new_visitor ? 'new' : 'returning',
        label: r.is_new_visitor ? '新访客' : '回访老客',
      }),
    };

    const fn = extractors[dimension] ?? extractors.page;
    return computeDimensionBreakdown(rows, sessions, fn, limit, rowSessionIds);
  }

  getVisits(
    siteId: string,
    bounds: DateRangeBounds,
    filters: AnalyticsFilters = {},
    page = 1,
    pageSize = 30,
  ): { total: number; page: number; pageSize: number; items: VisitSessionItem[] } {
    const rows = this.queryEvents(siteId, bounds.fromMs, bounds.toMs, filters);
    const { sessions: aggSessions, rowSessionIds } = summarizeSessions(rows);
    const bySession = new Map<string, EventRow[]>();
    for (const r of rows) {
      if (r.event_type === 'vitals' || r.event_type === 'identify') continue;
      const sid = rowSessionIds.get(r.id) ?? r.session_id;
      if (!aggSessions.has(sid)) continue;
      const list = bySession.get(sid) ?? [];
      list.push(r);
      bySession.set(sid, list);
    }

    const sessions: VisitSessionItem[] = [];
    for (const [sessionId, list] of bySession.entries()) {
      list.sort((a, b) => a.ts - b.ts);
      const agg = aggSessions.get(sessionId);
      const first = list[0];
      const last = list[list.length - 1];
      const pageviews = list.filter((e) => e.event_type === 'pageview');
      const customEvents = list.filter((e) => e.event_type === 'event');
      const durationSeconds = agg ? agg.durationSec : 0;

      sessions.push({
        sessionId,
        visitorHash: first.visitor_hash.slice(0, 12),
        isNewVisitor: Boolean(first.is_new_visitor),
        startedAt: first.ts,
        endedAt: last.ts,
        durationSeconds,
        pageviews: pageviews.length,
        events: customEvents.length,
        entryPath: pageviews[0]?.path ?? first.path,
        exitPath: pageviews[pageviews.length - 1]?.path ?? last.path,
        channel: first.channel,
        referrerHost: first.referrer_host,
        utmSource: first.utm_source,
        utmCampaign: first.utm_campaign,
        country: first.country,
        region: first.region,
        city: first.city,
        device: first.device,
        browser: first.browser,
        os: first.os,
        screen: first.screen,
        maskedIp: first.masked_ip,
        trail: list
          .filter((e) => e.event_type === 'pageview' || e.event_type === 'event' || e.event_type === 'revenue')
          .slice(0, 30)
          .map((e) => ({ ts: e.ts, type: e.event_type, path: e.path, eventName: e.event_name })),
      });
    }

    sessions.sort((a, b) => b.startedAt - a.startedAt);
    const start = (page - 1) * pageSize;
    return {
      total: sessions.length,
      page,
      pageSize,
      items: sessions.slice(start, start + pageSize),
    };
  }

  getVitals(siteId: string, bounds: DateRangeBounds, filters: AnalyticsFilters = {}): VitalsResponse {
    const rows = this.queryEvents(siteId, bounds.fromMs, bounds.toMs, filters).filter(
      (r) => r.event_type === 'vitals' && r.vital_name && typeof r.vital_value === 'number',
    );

    const thresholds: Record<VitalMetricSummary['metric'], [number, number]> = {
      LCP: [2500, 4000],
      INP: [200, 500],
      CLS: [0.1, 0.25],
      TTFB: [800, 1800],
      FCP: [1800, 3000],
    };

    const percentile = (sorted: number[], p: number): number | null => {
      if (!sorted.length) return null;
      const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1));
      return Number(sorted[idx].toFixed(sorted[idx] < 10 ? 3 : 0));
    };

    const metrics: VitalMetricSummary['metric'][] = ['LCP', 'INP', 'CLS', 'TTFB', 'FCP'];
    const summary: VitalMetricSummary[] = metrics.map((metric) => {
      const vals = rows
        .filter((r) => r.vital_name === metric)
        .map((r) => Number(r.vital_value))
        .sort((a, b) => a - b);
      const [goodMax, poorMin] = thresholds[metric];
      const samples = vals.length;
      if (!samples) {
        return {
          metric,
          p75: null,
          p90: null,
          samples: 0,
          goodRate: 0,
          needsImprovementRate: 0,
          poorRate: 0,
          rating: 'none',
        };
      }
      const p75 = percentile(vals, 0.75)!;
      const p90 = percentile(vals, 0.9)!;
      const good = vals.filter((v) => v <= goodMax).length;
      const poor = vals.filter((v) => v > poorMin).length;
      const ni = samples - good - poor;
      return {
        metric,
        p75,
        p90,
        samples,
        goodRate: Number(((good / samples) * 100).toFixed(1)),
        needsImprovementRate: Number(((ni / samples) * 100).toFixed(1)),
        poorRate: Number(((poor / samples) * 100).toFixed(1)),
        rating: p75 <= goodMax ? 'good' : p75 <= poorMin ? 'needs-improvement' : 'poor',
      };
    });

    const pageBuckets = new Map<string, Record<string, number[]>>();
    for (const r of rows) {
      const bucket = pageBuckets.get(r.path) ?? {};
      const key = r.vital_name!;
      bucket[key] = bucket[key] ?? [];
      bucket[key].push(Number(r.vital_value));
      pageBuckets.set(r.path, bucket);
    }

    const byPage = [...pageBuckets.entries()]
      .map(([path, map]) => {
        const p75Of = (m: string) => {
          const arr = (map[m] ?? []).slice().sort((a, b) => a - b);
          return percentile(arr, 0.75);
        };
        const samples = Object.values(map).reduce((acc, a) => acc + a.length, 0);
        return {
          path,
          samples,
          lcp: p75Of('LCP'),
          inp: p75Of('INP'),
          cls: p75Of('CLS'),
          ttfb: p75Of('TTFB'),
          fcp: p75Of('FCP'),
        };
      })
      .sort((a, b) => b.samples - a.samples)
      .slice(0, 30);

    return { summary, byPage };
  }

  getBotStats(siteId: string, bounds: DateRangeBounds): BotStatsResponse {
    const rows = this.db.all<{
      id: string;
      ts: number;
      bot_name: string;
      category: string;
      path: string;
      user_agent: string;
      masked_ip: string;
    }>(
      'SELECT * FROM bot_hits WHERE site_id = ? AND ts >= ? AND ts <= ? ORDER BY ts DESC LIMIT 2000',
      siteId,
      bounds.fromMs,
      bounds.toMs,
    );

    let ai = 0;
    let search = 0;
    let other = 0;
    const byBotMap = new Map<string, { botName: string; category: string; hits: number }>();

    for (const r of rows) {
      if (r.category === 'ai') ai++;
      else if (r.category === 'search') search++;
      else other++;

      const key = `${r.bot_name}|${r.category}`;
      const item = byBotMap.get(key) ?? { botName: r.bot_name, category: r.category, hits: 0 };
      item.hits++;
      byBotMap.set(key, item);
    }

    const total = rows.length;
    return {
      totalHits: total,
      aiCrawlerHits: ai,
      searchCrawlerHits: search,
      otherBotHits: other,
      byBot: [...byBotMap.values()]
        .sort((a, b) => b.hits - a.hits)
        .map((item) => ({
          ...item,
          share: total > 0 ? Number(((item.hits / total) * 100).toFixed(1)) : 0,
        })),
      recentHits: rows.slice(0, 60).map((r) => ({
        id: r.id,
        ts: r.ts,
        botName: r.bot_name,
        category: r.category,
        path: r.path,
        userAgent: r.user_agent,
        maskedIp: r.masked_ip,
      })),
    };
  }
}
