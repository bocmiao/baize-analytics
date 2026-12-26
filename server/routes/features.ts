import type { FastifyInstance } from 'fastify';
import QRCode from 'qrcode';
import { z } from 'zod';
import type { AppServices } from '../app.js';
import { resolveDateBounds } from '../services/analytics.js';
import { PROVIDER_PRESETS } from '../services/ai.js';
import { newId } from '../utils/crypto.js';
import { badRequest } from '../utils/errors.js';

const goalSchema = z.object({
  name: z.string().trim().min(1).max(80),
  type: z.enum(['pageview', 'event']),
  matchValue: z.string().trim().min(1).max(256),
});

const funnelSchema = z.object({
  name: z.string().trim().min(1).max(80),
  steps: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(64),
        type: z.enum(['pageview', 'event']),
        matchValue: z.string().trim().min(1).max(256),
      }),
    )
    .min(2)
    .max(8),
});

const campaignSchema = z.object({
  name: z.string().trim().min(1).max(80),
  targetUrl: z.string().trim().url('请输入有效的目标 URL'),
  utmSource: z.string().trim().min(1).max(80),
  utmMedium: z.string().trim().max(80).optional().default(''),
  utmCampaign: z.string().trim().max(80).optional().default(''),
  utmTerm: z.string().trim().max(80).optional().default(''),
  utmContent: z.string().trim().max(80).optional().default(''),
});

const directorySchema = z.object({
  name: z.string().trim().min(1).max(64),
  prefix: z.string().trim().startsWith('/', '目录前缀需以 / 开头').max(128),
});

const aiSettingsSchema = z.object({
  provider: z.enum(['openai', 'deepseek', 'anthropic', 'gemini', 'openrouter', 'ollama', 'custom']),
  baseUrl: z.string().trim().min(1).max(512),
  model: z.string().trim().min(1).max(128),
  apiKey: z.string().max(512).optional(),
  enabled: z.boolean().optional().default(true),
});

function buildCampaignUrl(c: {
  target_url: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  utm_term: string;
  utm_content: string;
}): string {
  try {
    const u = new URL(c.target_url);
    if (c.utm_source) u.searchParams.set('utm_source', c.utm_source);
    if (c.utm_medium) u.searchParams.set('utm_medium', c.utm_medium);
    if (c.utm_campaign) u.searchParams.set('utm_campaign', c.utm_campaign);
    if (c.utm_term) u.searchParams.set('utm_term', c.utm_term);
    if (c.utm_content) u.searchParams.set('utm_content', c.utm_content);
    return u.toString();
  } catch {
    return c.target_url;
  }
}

export function registerFeatureRoutes(app: FastifyInstance, services: AppServices) {
  // ---- Goals ----
  app.get('/api/sites/:siteId/goals', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'read');
    const q = req.query as Record<string, string | undefined>;
    const bounds = resolveDateBounds(q.from, q.to);
    const rows = services.analytics.queryEvents(siteId, bounds.fromMs, bounds.toMs);
    const sessionsCount = new Set(rows.map((r) => r.session_id)).size;
    return {
      definitions: services.conversions.listGoals(siteId),
      metrics: services.conversions.evaluateGoals(siteId, rows, sessionsCount),
    };
  });

  app.post('/api/sites/:siteId/goals', async (req, reply) => {
    const { siteId } = req.params as { siteId: string };
    const { user } = services.auth.authorizeSite(req, siteId, 'write');
    const body = goalSchema.parse(req.body);
    const id = newId();
    services.db.run(
      'INSERT INTO goals(id, site_id, name, type, match_value, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      id, siteId, body.name, body.type, body.matchValue, Date.now(),
    );
    services.auth.audit(siteId, user, 'goal.create', { id, name: body.name });
    return reply.code(201).send({ id });
  });

  app.delete('/api/sites/:siteId/goals/:goalId', async (req) => {
    const { siteId, goalId } = req.params as { siteId: string; goalId: string };
    const { user } = services.auth.authorizeSite(req, siteId, 'write');
    services.db.run('DELETE FROM goals WHERE id = ? AND site_id = ?', goalId, siteId);
    services.auth.audit(siteId, user, 'goal.delete', { goalId });
    return { deleted: true };
  });

  // ---- Funnels ----
  app.get('/api/sites/:siteId/funnels', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'read');
    const q = req.query as Record<string, string | undefined>;
    const bounds = resolveDateBounds(q.from, q.to);
    const rows = services.analytics.queryEvents(siteId, bounds.fromMs, bounds.toMs);
    return {
      definitions: services.conversions.listFunnels(siteId),
      results: services.conversions.evaluateFunnels(siteId, rows),
    };
  });

  app.post('/api/sites/:siteId/funnels', async (req, reply) => {
    const { siteId } = req.params as { siteId: string };
    const { user } = services.auth.authorizeSite(req, siteId, 'write');
    const body = funnelSchema.parse(req.body);
    const id = newId();
    services.db.run(
      'INSERT INTO funnels(id, site_id, name, steps_json, created_at) VALUES (?, ?, ?, ?, ?)',
      id, siteId, body.name, JSON.stringify(body.steps), Date.now(),
    );
    services.auth.audit(siteId, user, 'funnel.create', { id, name: body.name });
    return reply.code(201).send({ id });
  });

  app.delete('/api/sites/:siteId/funnels/:funnelId', async (req) => {
    const { siteId, funnelId } = req.params as { siteId: string; funnelId: string };
    const { user } = services.auth.authorizeSite(req, siteId, 'write');
    services.db.run('DELETE FROM funnels WHERE id = ? AND site_id = ?', funnelId, siteId);
    services.auth.audit(siteId, user, 'funnel.delete', { funnelId });
    return { deleted: true };
  });

  // ---- Custom Events, Retention, Journeys, Annotations ----
  app.get('/api/sites/:siteId/events', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'read');
    const q = req.query as Record<string, string | undefined>;
    const bounds = resolveDateBounds(q.from, q.to, undefined, site.timezone);
    const rows = services.analytics.queryEvents(siteId, bounds.fromMs, bounds.toMs);
    return { events: services.conversions.evaluateEvents(rows, site.timezone) };
  });

  app.get('/api/sites/:siteId/annotations', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'read');
    const q = req.query as Record<string, string | undefined>;
    return { annotations: services.analytics.listAnnotations(siteId, q.from, q.to) };
  });

  app.post('/api/sites/:siteId/annotations', async (req, reply) => {
    const { siteId } = req.params as { siteId: string };
    const { user } = services.auth.authorizeSite(req, siteId, 'write');
    const body = z
      .object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式需为 YYYY-MM-DD'),
        title: z.string().trim().min(1, '请输入标注标题').max(80),
        category: z.enum(['release', 'campaign', 'incident', 'note']).default('release'),
      })
      .parse(req.body);
    const id = newId();
    services.db.run(
      'INSERT INTO annotations(id, site_id, date, title, category, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      id, siteId, body.date, body.title, body.category, Date.now(),
    );
    services.auth.audit(siteId, user, 'annotation.create', { date: body.date, title: body.title });
    return reply.code(201).send({ id });
  });

  app.delete('/api/sites/:siteId/annotations/:annotationId', async (req) => {
    const { siteId, annotationId } = req.params as { siteId: string; annotationId: string };
    services.auth.authorizeSite(req, siteId, 'write');
    services.db.run('DELETE FROM annotations WHERE id = ? AND site_id = ?', annotationId, siteId);
    return { deleted: true };
  });

  app.get('/api/sites/:siteId/retention', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'read');
    const q = req.query as Record<string, string | undefined>;
    const bounds = resolveDateBounds(q.from, q.to);
    const rows = services.analytics.queryEvents(siteId, bounds.fromMs, bounds.toMs);
    return { cohorts: services.conversions.evaluateRetention(rows, site.timezone, 7) };
  });

  app.get('/api/sites/:siteId/journeys', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'read');
    const q = req.query as Record<string, string | undefined>;
    const bounds = resolveDateBounds(q.from, q.to, undefined, site.timezone);
    const rows = services.analytics.queryEvents(siteId, bounds.fromMs, bounds.toMs);
    return { transitions: services.conversions.evaluateJourneys(rows, 25) };
  });

  app.get('/api/sites/:siteId/scroll-depth', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'read');
    const q = req.query as Record<string, string | undefined>;
    const bounds = resolveDateBounds(q.from, q.to, undefined, site.timezone);
    const rows = services.analytics.queryEvents(siteId, bounds.fromMs, bounds.toMs);

    const totalVisitors = new Set<string>();
    const pageVisitors = new Map<string, { pv: number; visitors: Set<string>; d25: Set<string>; d50: Set<string>; d75: Set<string>; d100: Set<string> }>();
    const depthVisitors: Record<25 | 50 | 75 | 100, Set<string>> = {
      25: new Set(),
      50: new Set(),
      75: new Set(),
      100: new Set(),
    };

    for (const r of rows) {
      if (r.event_type === 'pageview') {
        totalVisitors.add(r.visitor_hash);
        const entry = pageVisitors.get(r.path) ?? {
          pv: 0,
          visitors: new Set(),
          d25: new Set(),
          d50: new Set(),
          d75: new Set(),
          d100: new Set(),
        };
        entry.pv++;
        entry.visitors.add(r.visitor_hash);
        pageVisitors.set(r.path, entry);
      } else if (r.event_type === 'event' && r.event_name === 'scroll') {
        try {
          const props = JSON.parse(r.props_json || '{}') as { depth?: number };
          const d = Number(props.depth) as 25 | 50 | 75 | 100;
          if (d === 25 || d === 50 || d === 75 || d === 100) {
            depthVisitors[d].add(r.visitor_hash);
            const entry = pageVisitors.get(r.path);
            if (entry) {
              if (d === 25) entry.d25.add(r.visitor_hash);
              if (d === 50) entry.d50.add(r.visitor_hash);
              if (d === 75) entry.d75.add(r.visitor_hash);
              if (d === 100) entry.d100.add(r.visitor_hash);
            }
          }
        } catch {}
      }
    }

    const base = Math.max(totalVisitors.size, 1);
    const overall = ([25, 50, 75, 100] as const).map((depth) => ({
      depth,
      visitors: depthVisitors[depth].size,
      rate: totalVisitors.size > 0 ? Number(((depthVisitors[depth].size / base) * 100).toFixed(1)) : 0,
    }));

    const byPage = [...pageVisitors.entries()]
      .filter(([, v]) => v.pv >= 3 && v.d25.size > 0)
      .sort(([, a], [, b]) => b.pv - a.pv)
      .slice(0, 20)
      .map(([path, v]) => {
        const denom = Math.max(v.visitors.size, 1);
        return {
          path,
          pageviews: v.pv,
          r25: Number(((v.d25.size / denom) * 100).toFixed(1)),
          r50: Number(((v.d50.size / denom) * 100).toFixed(1)),
          r75: Number(((v.d75.size / denom) * 100).toFixed(1)),
          r100: Number(((v.d100.size / denom) * 100).toFixed(1)),
        };
      });

    return { overall, byPage };
  });

  // ---- UTM Campaigns & QR Code ----
  app.get('/api/sites/:siteId/campaigns', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'read');
    const rows = services.db.all<{
      id: string;
      site_id: string;
      name: string;
      target_url: string;
      utm_source: string;
      utm_medium: string;
      utm_campaign: string;
      utm_term: string;
      utm_content: string;
      created_at: number;
    }>('SELECT * FROM campaigns WHERE site_id = ? ORDER BY created_at DESC', siteId);

    return {
      campaigns: rows.map((r) => ({
        id: r.id,
        siteId: r.site_id,
        name: r.name,
        targetUrl: r.target_url,
        utmSource: r.utm_source,
        utmMedium: r.utm_medium,
        utmCampaign: r.utm_campaign,
        utmTerm: r.utm_term,
        utmContent: r.utm_content,
        fullUrl: buildCampaignUrl(r),
        createdAt: new Date(r.created_at).toISOString(),
      })),
    };
  });

  app.post('/api/sites/:siteId/campaigns', async (req, reply) => {
    const { siteId } = req.params as { siteId: string };
    const { user } = services.auth.authorizeSite(req, siteId, 'write');
    const body = campaignSchema.parse(req.body);
    const id = newId();
    services.db.run(
      `INSERT INTO campaigns(id, site_id, name, target_url, utm_source, utm_medium, utm_campaign, utm_term, utm_content, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, siteId, body.name, body.targetUrl, body.utmSource, body.utmMedium, body.utmCampaign, body.utmTerm, body.utmContent, Date.now(),
    );
    services.auth.audit(siteId, user, 'campaign.create', { id, name: body.name });
    return reply.code(201).send({ id });
  });

  app.delete('/api/sites/:siteId/campaigns/:campaignId', async (req) => {
    const { siteId, campaignId } = req.params as { siteId: string; campaignId: string };
    services.auth.authorizeSite(req, siteId, 'write');
    services.db.run('DELETE FROM campaigns WHERE id = ? AND site_id = ?', campaignId, siteId);
    return { deleted: true };
  });

  app.get('/api/qrcode', async (req) => {
    services.auth.getRequestUser(req);
    const url = String((req.query as { url?: string }).url ?? '').trim();
    if (!url || url.length > 2048) throw badRequest('请提供有效的 URL');
    const dataUrl = await QRCode.toDataURL(url, {
      margin: 2,
      width: 240,
      color: { dark: '#0B1F44', light: '#FFFFFF' },
    });
    return { dataUrl };
  });

  // ---- Directory Rules ----
  app.get('/api/sites/:siteId/directories', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'read');
    const rows = services.db.all<{ id: string; site_id: string; name: string; prefix: string; created_at: number }>(
      'SELECT * FROM directory_rules WHERE site_id = ? ORDER BY created_at DESC',
      siteId,
    );
    return {
      rules: rows.map((r) => ({
        id: r.id,
        siteId: r.site_id,
        name: r.name,
        prefix: r.prefix,
        createdAt: new Date(r.created_at).toISOString(),
      })),
    };
  });

  app.post('/api/sites/:siteId/directories', async (req, reply) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'write');
    const body = directorySchema.parse(req.body);
    const id = newId();
    services.db.run(
      'INSERT INTO directory_rules(id, site_id, name, prefix, created_at) VALUES (?, ?, ?, ?, ?)',
      id, siteId, body.name, body.prefix, Date.now(),
    );
    return reply.code(201).send({ id });
  });

  app.delete('/api/sites/:siteId/directories/:ruleId', async (req) => {
    const { siteId, ruleId } = req.params as { siteId: string; ruleId: string };
    services.auth.authorizeSite(req, siteId, 'write');
    services.db.run('DELETE FROM directory_rules WHERE id = ? AND site_id = ?', ruleId, siteId);
    return { deleted: true };
  });

  // ---- SEO Health Audit ----
  app.get('/api/sites/:siteId/seo/scans', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'read');
    return { scans: services.seo.listScans(siteId) };
  });

  app.post('/api/sites/:siteId/seo/scan', async (req, reply) => {
    const { siteId } = req.params as { siteId: string };
    const { user, site } = services.auth.authorizeSite(req, siteId, 'write');
    const body = z
      .object({
        url: z.string().trim().optional(),
        maxPages: z.number().int().min(1).max(12).optional().default(6),
      })
      .parse(req.body ?? {});
    const target = body.url || `https://${site.domain}`;
    const scan = await services.seo.runScan(siteId, target, body.maxPages);
    services.auth.audit(siteId, user, 'seo.scan', { target, score: scan.score, pagesScanned: scan.pagesScanned });
    return reply.code(201).send({ scan });
  });

  // ---- Baize AI Copilot (BYOK) ----
  app.get('/api/sites/:siteId/ai/config', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'read');
    return {
      settings: services.ai.getSettings(siteId),
      presets: PROVIDER_PRESETS,
    };
  });

  app.put('/api/sites/:siteId/ai/config', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { user } = services.auth.authorizeSite(req, siteId, 'admin');
    const body = aiSettingsSchema.parse(req.body);
    const settings = services.ai.saveSettings(siteId, body);
    services.auth.audit(siteId, user, 'ai.configure', { provider: body.provider, model: body.model });
    return { settings };
  });

  app.get('/api/sites/:siteId/ai/messages', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'read');
    return { messages: services.ai.listMessages(siteId) };
  });

  app.post('/api/sites/:siteId/ai/ask', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'read');
    const body = z
      .object({
        question: z.string().trim().min(1).max(2000),
        from: z.string().optional(),
        to: z.string().optional(),
      })
      .parse(req.body);

    return services.ai.ask(siteId, site.name, site.domain, site.timezone, body.question, {
      from: body.from,
      to: body.to,
    });
  });

  app.delete('/api/sites/:siteId/ai/messages', async (req) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'write');
    services.ai.clearMessages(siteId);
    return { cleared: true };
  });
}
