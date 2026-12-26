import type { FastifyInstance } from 'fastify';
import { readFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import type { AppServices } from '../app.js';
import { resolveDateBounds } from '../services/analytics.js';
import { hashPassword, newId, newToken, sha256Hex, verifyPassword } from '../utils/crypto.js';
import { badRequest, forbidden, notFound, unauthorized } from '../utils/errors.js';

export function registerGovernanceRoutes(app: FastifyInstance, services: AppServices) {
  // ---- Public Share Links ----
  app.get('/api/sites/:siteId/shares', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'read');
    const rows = services.db.all<{
      id: string;
      site_id: string;
      token: string;
      title: string;
      password_hash: string | null;
      expires_at: number | null;
      created_at: number;
    }>('SELECT * FROM shares WHERE site_id = ? ORDER BY created_at DESC', siteId);

    return {
      shares: rows.map((r) => ({
        id: r.id,
        siteId: r.site_id,
        token: r.token,
        title: r.title,
        hasPassword: Boolean(r.password_hash),
        expiresAt: r.expires_at ? new Date(r.expires_at).toISOString() : null,
        createdAt: new Date(r.created_at).toISOString(),
      })),
    };
  });

  app.post('/api/sites/:siteId/shares', async (req, reply) => {
    const { siteId } = req.params as { siteId: string };
    const { user, site } = services.auth.authorizeSite(req, siteId, 'admin');
    const body = z
      .object({
        title: z.string().trim().max(80).optional(),
        password: z.string().max(64).optional(),
        expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
      })
      .parse(req.body ?? {});

    const id = newId();
    const token = newToken(16);
    const passwordHash = body.password?.trim() ? await hashPassword(body.password.trim()) : null;
    const expiresAt = body.expiresInDays ? Date.now() + body.expiresInDays * 86_400_000 : null;
    const title = body.title?.trim() || `${site.name} 公开报表`;

    services.db.run(
      'INSERT INTO shares(id, site_id, token, title, password_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      id, siteId, token, title, passwordHash, expiresAt, Date.now(),
    );
    services.auth.audit(siteId, user, 'share.create', { id, title, hasPassword: Boolean(passwordHash) });
    return reply.code(201).send({ id, token, url: `${services.config.publicUrl}/share/${token}` });
  });

  app.delete('/api/sites/:siteId/shares/:shareId', async (req) => {
    const { siteId, shareId } = req.params as { siteId: string; shareId: string };
    const { user } = services.auth.authorizeSite(req, siteId, 'admin');
    services.db.run('DELETE FROM shares WHERE id = ? AND site_id = ?', shareId, siteId);
    services.auth.audit(siteId, user, 'share.revoke', { shareId });
    return { deleted: true };
  });

  // Public share data endpoint (no auth cookie required)
  app.post('/api/public/shares/:token', async (req) => {
    const { token } = req.params as { token: string };
    const share = services.db.get<{
      id: string;
      site_id: string;
      title: string;
      password_hash: string | null;
      expires_at: number | null;
    }>('SELECT * FROM shares WHERE token = ?', token);

    if (!share) throw notFound('分享链接不存在或已被撤销', 'SHARE_NOT_FOUND');
    if (share.expires_at && share.expires_at < Date.now()) {
      throw forbidden('该分享链接已过期', 'SHARE_EXPIRED');
    }

    const body = z
      .object({
        password: z.string().optional(),
        from: z.string().optional(),
        to: z.string().optional(),
      })
      .parse(req.body ?? {});

    if (share.password_hash) {
      if (!body.password) {
        throw unauthorized('此报表受密码保护，请输入访问密码', 'SHARE_PASSWORD_REQUIRED');
      }
      const ok = await verifyPassword(body.password, share.password_hash);
      if (!ok) throw unauthorized('访问密码错误', 'SHARE_PASSWORD_INVALID');
    }

    const site = services.db.get<{ name: string; domain: string; timezone: string }>(
      'SELECT name, domain, timezone FROM sites WHERE id = ?',
      share.site_id,
    );
    if (!site) throw notFound('站点不存在');

    const bounds = resolveDateBounds(body.from, body.to);
    const overview = services.analytics.getOverview(share.site_id, site.timezone, bounds, {}, true);
    return {
      title: share.title,
      siteName: site.name,
      domain: site.domain,
      timezone: site.timezone,
      overview,
    };
  });

  // Embeddable live visitor SVG badge (supports 4 styles: dark | light | live | dual)
  app.get('/api/public/badge/:siteId.svg', async (req, reply) => {
    const { siteId } = req.params as { siteId: string };
    const style = String((req.query as { style?: string }).style || 'dark');
    const exists = services.db.get<{ id: string }>('SELECT id FROM sites WHERE id = ?', siteId);
    if (!exists) throw notFound('站点不存在');
    const row = services.db.get<{ pv: number; uv: number }>(
      `SELECT SUM(CASE WHEN event_type = 'pageview' THEN 1 ELSE 0 END) AS pv,
              COUNT(DISTINCT visitor_hash) AS uv
       FROM events WHERE site_id = ?`,
      siteId,
    );
    const pv = Number(row?.pv ?? 0).toLocaleString();
    const uv = Number(row?.uv ?? 0).toLocaleString();
    const online = services.analytics.getActiveVisitorCount(siteId, 15 * 60_000);

    let svg = '';
    if (style === 'light') {
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="172" height="26" role="img" aria-label="白泽统计 PV: ${pv}">
  <rect x="0.5" y="0.5" width="171" height="25" rx="7" fill="#FFFFFF" stroke="#CBD5E1"/>
  <rect x="96" y="1" width="75" height="24" rx="6.5" fill="#EFF6FF"/>
  <text x="12" y="17" fill="#334155" font-family="system-ui,-apple-system,sans-serif" font-size="11" font-weight="600">白泽统计 · PV</text>
  <text x="133" y="17" text-anchor="middle" fill="#0B69FF" font-family="system-ui,-apple-system,sans-serif" font-size="11.5" font-weight="700">${pv}</text>
</svg>`;
    } else if (style === 'live') {
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="154" height="26" role="img" aria-label="在线访客: ${online}">
  <rect width="154" height="26" rx="13" fill="#0F172A"/>
  <circle cx="16" cy="13" r="4" fill="#10B981"/>
  <text x="27" y="17" fill="#F8FAFC" font-family="system-ui,-apple-system,sans-serif" font-size="11" font-weight="600">当前在线 ${online} 人</text>
</svg>`;
    } else if (style === 'dual') {
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="236" height="26" role="img" aria-label="PV ${pv} UV ${uv}">
  <rect width="236" height="26" rx="7" fill="#0B1F44"/>
  <rect x="74" y="3" width="78" height="20" rx="5" fill="#0B69FF"/>
  <rect x="156" y="3" width="76" height="20" rx="5" fill="#0D9488"/>
  <text x="11" y="17" fill="#E2E8F0" font-family="system-ui,-apple-system,sans-serif" font-size="11" font-weight="600">白泽统计</text>
  <text x="113" y="17" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="10.5" font-weight="700">PV ${pv}</text>
  <text x="194" y="17" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="10.5" font-weight="700">UV ${uv}</text>
</svg>`;
    } else {
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="168" height="26" role="img" aria-label="白泽统计 PV: ${pv}">
  <rect width="168" height="26" rx="7" fill="#0B1F44"/>
  <rect x="96" width="72" height="26" rx="7" fill="#0B69FF"/>
  <rect x="96" width="8" height="26" fill="#0B69FF"/>
  <text x="11" y="17" fill="#E2E8F0" font-family="system-ui,-apple-system,sans-serif" font-size="11" font-weight="600">白泽统计 · PV</text>
  <text x="132" y="17" text-anchor="middle" fill="#FFFFFF" font-family="system-ui,-apple-system,sans-serif" font-size="11.5" font-weight="700">${pv}</text>
</svg>`;
    }
    return reply
      .header('Cache-Control', 'public, max-age=120')
      .header('Access-Control-Allow-Origin', '*')
      .type('image/svg+xml; charset=utf-8')
      .send(svg);
  });

  // ---- API Tokens ----
  app.get('/api/sites/:siteId/tokens', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'admin');
    const rows = services.db.all<{
      id: string;
      site_id: string;
      name: string;
      prefix: string;
      scopes_json: string;
      last_used_at: number | null;
      created_at: number;
    }>('SELECT id, site_id, name, prefix, scopes_json, last_used_at, created_at FROM api_tokens WHERE site_id = ? ORDER BY created_at DESC', siteId);

    return {
      tokens: rows.map((r) => ({
        id: r.id,
        siteId: r.site_id,
        name: r.name,
        prefix: r.prefix,
        scopes: JSON.parse(r.scopes_json || '["read"]') as string[],
        lastUsedAt: r.last_used_at ? new Date(r.last_used_at).toISOString() : null,
        createdAt: new Date(r.created_at).toISOString(),
      })),
    };
  });

  app.post('/api/sites/:siteId/tokens', async (req, reply) => {
    const { siteId } = req.params as { siteId: string };
    const { user } = services.auth.authorizeSite(req, siteId, 'admin');
    const body = z
      .object({
        name: z.string().trim().min(1).max(64),
        scopes: z.array(z.enum(['read', 'write', 'admin'])).min(1).default(['read']),
      })
      .parse(req.body);

    const id = newId();
    const rawToken = `bzk_${newToken(24)}`;
    const prefix = rawToken.slice(0, 12);
    services.db.run(
      'INSERT INTO api_tokens(id, site_id, name, prefix, token_hash, scopes_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      id, siteId, body.name, prefix, sha256Hex(rawToken), JSON.stringify(body.scopes), Date.now(),
    );
    services.auth.audit(siteId, user, 'token.create', { id, name: body.name, scopes: body.scopes });
    return reply.code(201).send({ id, prefix, token: rawToken });
  });

  app.delete('/api/sites/:siteId/tokens/:tokenId', async (req) => {
    const { siteId, tokenId } = req.params as { siteId: string; tokenId: string };
    const { user } = services.auth.authorizeSite(req, siteId, 'admin');
    services.db.run('DELETE FROM api_tokens WHERE id = ? AND site_id = ?', tokenId, siteId);
    services.auth.audit(siteId, user, 'token.revoke', { tokenId });
    return { deleted: true };
  });

  // ---- Alerts / Webhooks ----
  app.get('/api/sites/:siteId/alerts', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'read');
    const rows = services.db.all<{
      id: string;
      site_id: string;
      name: string;
      metric: 'pv_drop' | 'pv_spike' | 'bounce_high' | 'downtime_zero';
      threshold: number;
      webhook_url: string;
      enabled: number;
      last_triggered_at: number | null;
      created_at: number;
    }>('SELECT * FROM alerts WHERE site_id = ? ORDER BY created_at DESC', siteId);

    return {
      alerts: rows.map((r) => ({
        id: r.id,
        siteId: r.site_id,
        name: r.name,
        metric: r.metric,
        threshold: r.threshold,
        webhookUrl: r.webhook_url,
        enabled: Boolean(r.enabled),
        lastTriggeredAt: r.last_triggered_at ? new Date(r.last_triggered_at).toISOString() : null,
        createdAt: new Date(r.created_at).toISOString(),
      })),
    };
  });

  app.post('/api/sites/:siteId/alerts', async (req, reply) => {
    const { siteId } = req.params as { siteId: string };
    const { user } = services.auth.authorizeSite(req, siteId, 'admin');
    const body = z
      .object({
        name: z.string().trim().min(1).max(80),
        metric: z.enum(['pv_drop', 'pv_spike', 'bounce_high', 'downtime_zero', 'daily_high', 'daily_digest']),
        threshold: z.number().min(0).max(100000),
        webhookUrl: z.string().trim().url('请输入有效的 Webhook URL'),
      })
      .parse(req.body);
    const id = newId();
    services.db.run(
      'INSERT INTO alerts(id, site_id, name, metric, threshold, webhook_url, enabled, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)',
      id, siteId, body.name, body.metric, body.threshold, body.webhookUrl, Date.now(),
    );
    services.auth.audit(siteId, user, 'alert.create', { id, name: body.name });
    return reply.code(201).send({ id });
  });

  app.delete('/api/sites/:siteId/alerts/:alertId', async (req) => {
    const { siteId, alertId } = req.params as { siteId: string; alertId: string };
    services.auth.authorizeSite(req, siteId, 'admin');
    services.db.run('DELETE FROM alerts WHERE id = ? AND site_id = ?', alertId, siteId);
    return { deleted: true };
  });

  app.post('/api/sites/:siteId/alerts/:alertId/test', async (req) => {
    const { siteId, alertId } = req.params as { siteId: string; alertId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'admin');
    const rule = services.db.get<{ id: string; name: string; metric: string; threshold: number; webhook_url: string }>(
      'SELECT * FROM alerts WHERE id = ? AND site_id = ?',
      alertId,
      siteId,
    );
    if (!rule) throw notFound('告警规则不存在');
    const payload = {
      msg_type: 'text',
      content: {
        text: `[白泽统计测试告警] 站点「${site.name}」(${site.domain}) 规则「${rule.name}」Webhook 连通性测试成功。`,
      },
      baize: {
        event: 'alert.test',
        siteId: site.id,
        domain: site.domain,
        ruleName: rule.name,
        metric: rule.metric,
        threshold: rule.threshold,
        sentAt: new Date().toISOString(),
      },
    };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(rule.webhook_url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return { delivered: res.ok, status: res.status };
    } catch (err) {
      return { delivered: false, status: 0, error: err instanceof Error ? err.message : '网络请求失败' };
    } finally {
      clearTimeout(timer);
    }
  });

  app.post('/api/sites/:siteId/test-ping', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'write');
    const result = services.collector.ingest(
      {
        protocol_version: 2,
        site_id: siteId,
        sdk: 'baize-test-ping/2.1',
        events: [
          {
            type: 'pageview',
            url: `https://${site.domain}/`,
            path: '/',
            title: `${site.name} · 联调测试访问`,
            referrer: '',
            screen: '1440x900',
            language: 'zh-CN',
          },
        ],
      },
      {
        ip: req.ip || '127.0.0.1',
        userAgent: String(req.headers['user-agent'] ?? 'Mozilla/5.0 Chrome/132.0.0.0'),
        headers: { ...req.headers, 'x-geo-country': 'CN', 'x-geo-region': '上海', 'x-geo-city': '上海' },
      },
    );
    return { ok: true, accepted: result.accepted };
  });

  app.get('/api/sites/:siteId/my-ip', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'read');
    return { ip: (req.ip || '127.0.0.1').replace(/^::ffff:/, '') };
  });

  // One-click atomic SQLite hot snapshot backup download via VACUUM INTO
  app.get('/api/admin/backup', async (req, reply) => {
    const user = services.auth.getRequestUser(req);
    if (!user.isAdmin) throw forbidden('仅实例管理员可下载数据库备份');
    const snapPath = join(tmpdir(), `baize-snapshot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.db`);
    const escaped = snapPath.replace(/'/g, "''");
    services.db.raw.exec(`VACUUM INTO '${escaped}'`);
    try {
      const bytes = readFileSync(snapPath);
      const dateStr = new Date().toISOString().slice(0, 10);
      services.auth.audit(null, user, 'admin.backup_download', { bytes: bytes.length });
      return reply
        .header('Content-Disposition', `attachment; filename="baize-backup-${dateStr}.db"`)
        .type('application/octet-stream')
        .send(bytes);
    } finally {
      try {
        unlinkSync(snapPath);
      } catch {}
    }
  });

  app.get('/api/sites/:siteId/privacy/usage', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'admin');
    return services.analytics.getStorageUsage(siteId, services.config.dbPath, site.retentionDays);
  });

  // ---- Team Members ----
  app.get('/api/sites/:siteId/members', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'read');
    const rows = services.db.all<{
      user_id: string;
      email: string;
      name: string;
      role: string;
      created_at: number;
    }>(
      `SELECT m.user_id, u.email, u.name, m.role, m.created_at
       FROM site_members m JOIN users u ON u.id = m.user_id
       WHERE m.site_id = ? ORDER BY m.created_at ASC`,
      siteId,
    );
    return {
      members: rows.map((r) => ({
        userId: r.user_id,
        email: r.email,
        name: r.name,
        role: r.role,
        createdAt: new Date(r.created_at).toISOString(),
      })),
    };
  });

  app.post('/api/sites/:siteId/members', async (req, reply) => {
    const { siteId } = req.params as { siteId: string };
    const { user } = services.auth.authorizeSite(req, siteId, 'admin');
    const body = z
      .object({
        email: z.string().trim().min(2).max(256),
        name: z.string().trim().min(1).max(64).optional(),
        password: z.string().min(8).max(128).optional(),
        role: z.enum(['admin', 'analyst', 'viewer']).default('viewer'),
      })
      .parse(req.body);

    const email = body.email.toLowerCase();
    let memberUser = services.db.get<{ id: string }>('SELECT id FROM users WHERE email = ?', email);
    const now = Date.now();
    if (!memberUser) {
      if (!body.password) throw badRequest('该邮箱尚未注册，请为其设置初始密码（至少 8 位）');
      const uid = newId();
      const hash = await hashPassword(body.password);
      services.db.run(
        'INSERT INTO users(id, email, name, password_hash, is_admin, created_at) VALUES (?, ?, ?, ?, 0, ?)',
        uid, email, body.name || email.split('@')[0], hash, now,
      );
      memberUser = { id: uid };
    }

    services.db.run(
      `INSERT INTO site_members(site_id, user_id, role, created_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(site_id, user_id) DO UPDATE SET role = excluded.role`,
      siteId, memberUser.id, body.role, now,
    );
    services.auth.audit(siteId, user, 'member.upsert', { email, role: body.role });
    return reply.code(201).send({ userId: memberUser.id, email, role: body.role });
  });

  app.delete('/api/sites/:siteId/members/:userId', async (req) => {
    const { siteId, userId } = req.params as { siteId: string; userId: string };
    const { user } = services.auth.authorizeSite(req, siteId, 'admin');
    if (userId === user.id) throw badRequest('不能移除当前登录账号自身');
    services.db.run('DELETE FROM site_members WHERE site_id = ? AND user_id = ?', siteId, userId);
    return { deleted: true };
  });

  // ---- Data Export (CSV / JSON) & Privacy Purge & Audit Logs ----
  app.get('/api/sites/:siteId/export', async (req, reply) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'admin');
    const q = req.query as Record<string, string | undefined>;
    const format = q.format === 'json' ? 'json' : 'csv';
    const bounds = resolveDateBounds(q.from, q.to);
    const rows = services.analytics.queryEvents(siteId, bounds.fromMs, bounds.toMs).slice(0, 50_000);

    const filename = `baize-${site.domain}-${bounds.fromIso.slice(0, 10)}.${format}`;
    reply.header('Content-Disposition', `attachment; filename="${filename}"`);

    if (format === 'json') {
      return reply.type('application/json; charset=utf-8').send({
        site: { id: site.id, name: site.name, domain: site.domain },
        range: { from: bounds.fromIso, to: bounds.toIso },
        count: rows.length,
        events: rows,
      });
    }

    const header = 'timestamp,type,event_name,path,channel,referrer,country,region,city,device,browser,os,visible_ms,revenue';
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      header,
      ...rows.map((r) =>
        [
          new Date(r.ts).toISOString(),
          r.event_type,
          r.event_name ?? '',
          r.path,
          r.channel,
          r.referrer_host,
          r.country,
          r.region,
          r.city,
          r.device,
          r.browser,
          r.os,
          r.visible_ms,
          r.revenue,
        ]
          .map(escapeCsv)
          .join(','),
      ),
    ];
    return reply.type('text/csv; charset=utf-8').send('\uFEFF' + lines.join('\n'));
  });

  app.post('/api/sites/:siteId/privacy/purge', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { user } = services.auth.authorizeSite(req, siteId, 'admin');
    const body = z
      .object({
        olderThanDays: z.number().int().min(0).max(3650).optional(),
      })
      .parse(req.body ?? {});

    const cutoff =
      body.olderThanDays !== undefined
        ? Date.now() - body.olderThanDays * 86_400_000
        : Date.now() + 1;

    const deletedEvents = services.db.run('DELETE FROM events WHERE site_id = ? AND ts < ?', siteId, cutoff).changes;
    const deletedBots = services.db.run('DELETE FROM bot_hits WHERE site_id = ? AND ts < ?', siteId, cutoff).changes;
    services.auth.audit(siteId, user, 'privacy.purge', {
      olderThanDays: body.olderThanDays ?? 'all',
      deletedEvents,
      deletedBots,
    });
    return { deletedEvents, deletedBots };
  });

  app.get('/api/sites/:siteId/audit', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'admin');
    const rows = services.db.all<{
      id: string;
      actor_email: string | null;
      action: string;
      detail_json: string;
      created_at: number;
    }>('SELECT * FROM audit_logs WHERE site_id = ? ORDER BY created_at DESC LIMIT 80', siteId);

    return {
      logs: rows.map((r) => ({
        id: r.id,
        actorEmail: r.actor_email ?? 'system',
        action: r.action,
        detail: JSON.parse(r.detail_json || '{}'),
        createdAt: new Date(r.created_at).toISOString(),
      })),
    };
  });
}
