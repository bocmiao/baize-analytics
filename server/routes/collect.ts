import type { FastifyInstance } from 'fastify';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AppServices } from '../app.js';
import { collectEnvelopeSchema } from '../services/collector.js';
import { defaultSiteConfig, type SiteRow } from '../services/auth.js';
import { badRequest, notFound, tooManyRequests } from '../utils/errors.js';

export function registerCollectRoutes(app: FastifyInstance, services: AppServices) {
  const rateLimits = new Map<string, { count: number; resetAt: number }>();

  const checkRateLimit = (key: string, maxPerMin: number) => {
    const now = Date.now();
    const bucket = rateLimits.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateLimits.set(key, { count: 1, resetAt: now + 60_000 });
      if (rateLimits.size > 10_000) {
        for (const [k, v] of rateLimits) {
          if (v.resetAt <= now) rateLimits.delete(k);
        }
      }
      return;
    }
    bucket.count++;
    if (bucket.count > maxPerMin) throw tooManyRequests();
  };

  // Serve built lightweight tracker.js
  app.get('/tracker.js', async (_req, reply) => {
    const trackerPath = resolve('dist/tracker/tracker.js');
    if (!existsSync(trackerPath)) {
      return reply
        .code(404)
        .type('application/javascript; charset=utf-8')
        .send('/* tracker.js not built yet; run npm run build:tracker */');
    }
    const content = readFileSync(trackerPath, 'utf8');
    return reply
      .header('Access-Control-Allow-Origin', '*')
      .header('Cache-Control', 'public, max-age=3600')
      .type('application/javascript; charset=utf-8')
      .send(content);
  });

  // Serve offline China GeoJSON for ECharts map
  app.get('/api/geo/china.json', async (_req, reply) => {
    const mapPath = resolve('packages/geography/china.json');
    if (!existsSync(mapPath)) {
      throw notFound('地图数据文件未找到');
    }
    const raw = readFileSync(mapPath, 'utf8');
    return reply
      .header('Cache-Control', 'public, max-age=86400')
      .type('application/json; charset=utf-8')
      .send(raw);
  });

  // Public tracker config endpoint
  app.get('/api/tracker/config/:siteId', async (req, reply) => {
    const { siteId } = req.params as { siteId: string };
    const site = services.db.get<SiteRow>('SELECT * FROM sites WHERE id = ?', siteId);
    if (!site) throw notFound('站点不存在');
    const config = defaultSiteConfig(JSON.parse(site.config_json || '{}'));
    reply
      .header('Access-Control-Allow-Origin', '*')
      .header('Cache-Control', 'public, max-age=60');
    return {
      siteId: site.id,
      privacyMode: site.privacy_mode,
      consentRequired: config.consentRequired,
      vitalsEnabled: config.vitalsEnabled,
    };
  });

  // CORS preflight for cross-origin collect calls
  app.options('/api/collect', async (req, reply) => {
    return reply
      .header('Access-Control-Allow-Origin', req.headers.origin ?? '*')
      .header('Access-Control-Allow-Methods', 'POST, OPTIONS')
      .header('Access-Control-Allow-Headers', 'Content-Type')
      .header('Access-Control-Max-Age', '86400')
      .code(204)
      .send();
  });

  // Main event collection endpoint (accepts both application/json & text/plain sendBeacon)
  app.post('/api/collect', async (req, reply) => {
    reply.header('Access-Control-Allow-Origin', req.headers.origin ?? '*');
    let raw = req.body;
    if (typeof raw === 'string') {
      try {
        raw = JSON.parse(raw);
      } catch {
        throw badRequest('无效的 JSON 采集载荷', 'INVALID_JSON');
      }
    }

    const envelope = collectEnvelopeSchema.parse(raw);
    const firstHeader = (name: string) => {
      const val = req.headers[name];
      const str = Array.isArray(val) ? val[0] : val;
      return str ? str.split(',')[0].trim() : '';
    };
    const clientIp =
      firstHeader('eo-connecting-ip') ||
      firstHeader('eo-client-ip') ||
      firstHeader('cf-connecting-ip') ||
      firstHeader('x-real-ip') ||
      firstHeader('x-forwarded-for') ||
      req.ip ||
      '127.0.0.1';

    checkRateLimit(`${envelope.site_id}:${clientIp}`, 180);

    const result = services.collector.ingest(envelope, {
      ip: clientIp,
      userAgent: String(req.headers['user-agent'] ?? ''),
      headers: req.headers,
    });

    if (result.ignored || result.bot) {
      return reply.code(204).send();
    }
    return reply.code(202).send({ ok: true, accepted: result.accepted });
  });
}
