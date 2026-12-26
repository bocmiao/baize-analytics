import type { FastifyInstance } from 'fastify';
import { statSync } from 'node:fs';
import { z } from 'zod';
import type { AppServices } from '../app.js';
import type { PortfolioMeta, SiteWithSummary, UserRole } from '../../shared/types.js';
import { civilTimeToUtcMs } from '../services/analytics.js';
import { defaultSiteConfig, mapSiteRow, type SiteRow } from '../services/auth.js';
import { newSiteId, newToken } from '../utils/crypto.js';
import { formatCivilDate, normalizeDomain } from '../utils/parser.js';
import { conflict, forbidden } from '../utils/errors.js';

const siteCreateSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_-]{6,64}$/, '自定义站点 ID 仅支持 6–64 位字母、数字、下划线或连字符')
    .optional(),
  name: z.string().trim().min(1, '请输入站点名称').max(80),
  domain: z.string().trim().min(1, '请输入域名').max(255),
  timezone: z.string().trim().max(64).optional().default('Asia/Shanghai'),
  privacyMode: z.enum(['standard', 'cookieless']).optional().default('standard'),
  retentionDays: z.number().int().min(7).max(3650).optional().default(365),
  tags: z.array(z.string().trim().max(32)).max(12).optional().default([]),
});

const sitePatchSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  domain: z.string().trim().min(1).max(255).optional(),
  timezone: z.string().trim().max(64).optional(),
  privacyMode: z.enum(['standard', 'cookieless']).optional(),
  retentionDays: z.number().int().min(7).max(3650).optional(),
  tags: z.array(z.string().trim().max(32)).max(12).optional(),
  config: z
    .object({
      allowedHosts: z.array(z.string().trim().max(255)).max(30).optional(),
      excludedIps: z.array(z.string().trim().max(64)).max(100).optional(),
      consentRequired: z.boolean().optional(),
      vitalsEnabled: z.boolean().optional(),
      sessionTimeoutMinutes: z.number().int().min(5).max(180).optional(),
      aiReferrerHosts: z.array(z.string().trim().max(255)).max(50).optional(),
    })
    .optional(),
});

export function registerSiteRoutes(app: FastifyInstance, services: AppServices) {
  app.get('/api/sites', async (req) => {
    const user = services.auth.getRequestUser(req);
    const rows = user.isAdmin
      ? services.db.all<SiteRow & { member_role?: UserRole }>(
          `SELECT s.*, m.role AS member_role FROM sites s
           LEFT JOIN site_members m ON m.site_id = s.id AND m.user_id = ?
           ORDER BY s.created_at DESC`,
          user.id,
        )
      : services.db.all<SiteRow & { member_role: UserRole }>(
          `SELECT s.*, m.role AS member_role FROM sites s
           JOIN site_members m ON m.site_id = s.id
           WHERE m.user_id = ?
           ORDER BY s.created_at DESC`,
          user.id,
        );

    const now = Date.now();
    const start7d = now - 7 * 86_400_000;

    const sites: SiteWithSummary[] = rows.map((row) => {
      const base = mapSiteRow(row, row.member_role ?? 'owner');
      const tz = base.timezone || 'Asia/Shanghai';

      const todayStr = formatCivilDate(now, tz);
      const todayStartMs = civilTimeToUtcMs(todayStr, 0, 0, 0, 0, tz);
      const yesterdayStr = formatCivilDate(todayStartMs - 12 * 3600_000, tz);
      const yesterdayStartMs = civilTimeToUtcMs(yesterdayStr, 0, 0, 0, 0, tz);
      const monthStr = `${todayStr.slice(0, 7)}-01`;
      const monthStartMs = civilTimeToUtcMs(monthStr, 0, 0, 0, 0, tz);
      const scanFloorMs = Math.min(monthStartMs, yesterdayStartMs);

      const agg = services.db.get<{
        today_pv: number;
        today_uv: number;
        today_ip: number;
        yest_pv: number;
        yest_uv: number;
        yest_ip: number;
        month_pv: number;
        month_uv: number;
        month_ip: number;
      }>(
        `SELECT
           SUM(CASE WHEN ts >= ? AND event_type = 'pageview' THEN 1 ELSE 0 END) AS today_pv,
           COUNT(DISTINCT CASE WHEN ts >= ? AND event_type = 'pageview' THEN visitor_hash END) AS today_uv,
           COUNT(DISTINCT CASE WHEN ts >= ? AND event_type = 'pageview' THEN ip_hash END) AS today_ip,
           SUM(CASE WHEN ts >= ? AND ts < ? AND event_type = 'pageview' THEN 1 ELSE 0 END) AS yest_pv,
           COUNT(DISTINCT CASE WHEN ts >= ? AND ts < ? AND event_type = 'pageview' THEN visitor_hash END) AS yest_uv,
           COUNT(DISTINCT CASE WHEN ts >= ? AND ts < ? AND event_type = 'pageview' THEN ip_hash END) AS yest_ip,
           SUM(CASE WHEN ts >= ? AND event_type = 'pageview' THEN 1 ELSE 0 END) AS month_pv,
           COUNT(DISTINCT CASE WHEN ts >= ? AND event_type = 'pageview' THEN visitor_hash END) AS month_uv,
           COUNT(DISTINCT CASE WHEN ts >= ? AND event_type = 'pageview' THEN ip_hash END) AS month_ip
         FROM events
         WHERE site_id = ? AND ts >= ?`,
        todayStartMs,
        todayStartMs,
        todayStartMs,
        yesterdayStartMs,
        todayStartMs,
        yesterdayStartMs,
        todayStartMs,
        yesterdayStartMs,
        todayStartMs,
        monthStartMs,
        monthStartMs,
        monthStartMs,
        row.id,
        scanFloorMs,
      );

      const totalRow = services.db.get<{ cnt: number }>(
        'SELECT COUNT(*) AS cnt FROM events WHERE site_id = ?',
        row.id,
      );
      const totalEvents = Number(totalRow?.cnt ?? 0);

      // 7-day sparkline buckets
      const sparkRows = services.db.all<{ day_idx: number; pv: number }>(
        `SELECT CAST((ts - ?) / 86400000 AS INTEGER) AS day_idx, COUNT(*) AS pv
         FROM events
         WHERE site_id = ? AND event_type = 'pageview' AND ts >= ?
         GROUP BY day_idx`,
        start7d,
        row.id,
        start7d,
      );
      const sparkline = Array.from({ length: 7 }, () => 0);
      for (const sr of sparkRows) {
        if (sr.day_idx >= 0 && sr.day_idx < 7) {
          sparkline[sr.day_idx] = Number(sr.pv || 0);
        }
      }

      const todayPv = Number(agg?.today_pv ?? 0);
      const todayUv = Number(agg?.today_uv ?? 0);
      const todayIps = Number(agg?.today_ip ?? 0);

      return {
        ...base,
        todayPv,
        todayUv,
        todayIps,
        yesterday: {
          ip: Number(agg?.yest_ip ?? 0),
          pv: Number(agg?.yest_pv ?? 0),
          uv: Number(agg?.yest_uv ?? 0),
        },
        month: {
          ip: Number(agg?.month_ip ?? 0),
          pv: Number(agg?.month_pv ?? 0),
          uv: Number(agg?.month_uv ?? 0),
        },
        installed: totalEvents > 0 || Boolean(row.last_event_at),
        totalEvents,
        activeVisitors: services.analytics.getActiveVisitorCount(row.id, 15 * 60_000),
        sparkline,
      };
    });

    let dbSizeBytes = 0;
    try {
      dbSizeBytes = statSync(services.config.dbPath).size;
      try {
        dbSizeBytes += statSync(`${services.config.dbPath}-wal`).size;
      } catch {}
    } catch {}
    const totalBotsRow = services.db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM bot_hits');
    const portfolio: PortfolioMeta = {
      dbSizeBytes,
      totalEventsAllTime: sites.reduce((acc, s) => acc + s.totalEvents, 0),
      totalBotsFiltered: Number(totalBotsRow?.cnt ?? 0),
    };

    return { sites, portfolio };
  });

  app.post('/api/sites', async (req, reply) => {
    const user = services.auth.getRequestUser(req);
    if (!user.isAdmin) throw forbidden('仅实例管理员可创建新站点');
    const body = siteCreateSchema.parse(req.body);
    const id = body.id || newSiteId();
    if (services.db.get<{ id: string }>('SELECT id FROM sites WHERE id = ?', id)) {
      throw conflict('该站点 ID 已存在', 'SITE_ID_EXISTS');
    }
    const now = Date.now();
    const domain = normalizeDomain(body.domain);
    const bare = domain.replace(/^www\./, '');
    const config = defaultSiteConfig({
      allowedHosts: bare ? [bare, `www.${bare}`] : [domain],
    });

    services.db.transaction(() => {
      services.db.run(
        `INSERT INTO sites(id, name, domain, timezone, privacy_mode, retention_days, salt_secret, tags_json, config_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        body.name,
        domain,
        body.timezone,
        body.privacyMode,
        body.retentionDays,
        newToken(24),
        JSON.stringify(body.tags),
        JSON.stringify(config),
        now,
      );
      services.db.run(
        'INSERT INTO site_members(site_id, user_id, role, created_at) VALUES (?, ?, ?, ?)',
        id,
        user.id,
        'owner',
        now,
      );
    });

    services.auth.audit(id, user, 'site.create', { name: body.name, domain });
    const created = services.db.get<SiteRow>('SELECT * FROM sites WHERE id = ?', id)!;
    return reply.code(201).send({ site: mapSiteRow(created, 'owner') });
  });

  app.post('/api/sites/demo', async (req, reply) => {
    const user = services.auth.getRequestUser(req);
    if (!user.isAdmin) throw forbidden('仅管理员可生成演示站点');
    const result = services.seedDemo(user.id);
    const row = services.db.get<SiteRow>('SELECT * FROM sites WHERE id = ?', result.siteId)!;
    services.auth.audit(result.siteId, user, 'site.seed_demo', { eventsCreated: result.eventsCreated });
    return reply.code(201).send({
      site: mapSiteRow(row, 'owner'),
      eventsCreated: result.eventsCreated,
    });
  });

  app.get('/api/sites/:siteId', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'read');
    return { site };
  });

  app.patch('/api/sites/:siteId', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { user, siteRow, role } = services.auth.authorizeSite(req, siteId, 'admin');
    const body = sitePatchSchema.parse(req.body);

    const currentConfig = defaultSiteConfig(JSON.parse(siteRow.config_json || '{}'));
    const nextConfig = body.config ? { ...currentConfig, ...body.config } : currentConfig;
    const nextDomain = body.domain ? normalizeDomain(body.domain) : siteRow.domain;

    services.db.run(
      `UPDATE sites
       SET name = ?, domain = ?, timezone = ?, privacy_mode = ?, retention_days = ?, tags_json = ?, config_json = ?
       WHERE id = ?`,
      body.name ?? siteRow.name,
      nextDomain,
      body.timezone ?? siteRow.timezone,
      body.privacyMode ?? siteRow.privacy_mode,
      body.retentionDays ?? siteRow.retention_days,
      body.tags ? JSON.stringify(body.tags) : siteRow.tags_json,
      JSON.stringify(nextConfig),
      siteId,
    );

    services.auth.audit(siteId, user, 'site.update', { domain: nextDomain });
    const updated = services.db.get<SiteRow>('SELECT * FROM sites WHERE id = ?', siteId)!;
    return { site: mapSiteRow(updated, role) };
  });

  app.delete('/api/sites/:siteId', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { user, siteRow } = services.auth.authorizeSite(req, siteId, 'admin');
    services.db.run('DELETE FROM sites WHERE id = ?', siteId);
    services.auth.audit(null, user, 'site.delete', { siteId, name: siteRow.name, domain: siteRow.domain });
    return { deleted: true };
  });

  app.get('/api/sites/:siteId/verify', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { siteRow } = services.auth.authorizeSite(req, siteId, 'read');
    const totalRow = services.db.get<{ cnt: number; last_ts: number | null }>(
      'SELECT COUNT(*) AS cnt, MAX(ts) AS last_ts FROM events WHERE site_id = ?',
      siteId,
    );
    const recent24h = services.db.get<{ cnt: number }>(
      'SELECT COUNT(*) AS cnt FROM events WHERE site_id = ? AND ts >= ?',
      siteId,
      Date.now() - 86_400_000,
    );
    return {
      installed: Number(totalRow?.cnt ?? 0) > 0,
      totalEvents: Number(totalRow?.cnt ?? 0),
      eventsLast24h: Number(recent24h?.cnt ?? 0),
      lastEventAt: totalRow?.last_ts ? new Date(totalRow.last_ts).toISOString() : null,
      domain: siteRow.domain,
    };
  });
}
