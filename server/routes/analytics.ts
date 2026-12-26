import type { FastifyInstance } from 'fastify';
import type { AppServices } from '../app.js';
import type { AnalyticsFilters } from '../../shared/types.js';
import { resolveDateBounds } from '../services/analytics.js';
import { realtimeBus } from '../services/realtime-bus.js';

function parseFilters(query: Record<string, string | undefined>): AnalyticsFilters {
  const filters: AnalyticsFilters = {};
  if (query.path) filters.path = query.path;
  if (query.channel) filters.channel = query.channel;
  if (query.referrer) filters.referrer = query.referrer;
  if (query.country) filters.country = query.country;
  if (query.region) filters.region = query.region;
  if (query.city) filters.city = query.city;
  if (query.device) filters.device = query.device;
  if (query.browser) filters.browser = query.browser;
  if (query.os) filters.os = query.os;
  if (query.utmSource) filters.utmSource = query.utmSource;
  if (query.utmMedium) filters.utmMedium = query.utmMedium;
  if (query.utmCampaign) filters.utmCampaign = query.utmCampaign;
  if (query.eventName) filters.eventName = query.eventName;
  if (query.visitorType === 'new' || query.visitorType === 'returning') {
    filters.visitorType = query.visitorType;
  }
  return filters;
}

export function registerAnalyticsRoutes(app: FastifyInstance, services: AppServices) {
  app.get('/api/sites/:siteId/analytics/overview', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'read');
    const q = req.query as Record<string, string | undefined>;
    const bounds = resolveDateBounds(q.from, q.to, q.granularity, site.timezone);
    const filters = parseFilters(q);
    const compare = q.compare !== 'false' && q.compare !== '0';
    return services.analytics.getOverview(siteId, site.timezone, bounds, filters, compare);
  });

  app.get('/api/sites/:siteId/analytics/page-detail', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'read');
    const q = req.query as Record<string, string | undefined>;
    const bounds = resolveDateBounds(q.from, q.to, q.granularity, site.timezone);
    const filters = parseFilters(q);
    const targetPath = q.path || '/';
    return services.analytics.getPageDetail(siteId, site.timezone, targetPath, bounds, filters);
  });

  app.get('/api/sites/:siteId/analytics/realtime', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'read');
    return services.analytics.getRealtime(siteId, site.timezone);
  });

  app.get('/api/sites/:siteId/analytics/realtime/stream', async (req, reply) => {
    const { siteId } = req.params as { siteId: string };
    services.auth.authorizeSite(req, siteId, 'read');

    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    reply.raw.write(': connected\n\n');

    const unsubscribe = realtimeBus.subscribe(siteId, (event) => {
      try {
        reply.raw.write(`event: hit\ndata: ${JSON.stringify(event)}\n\n`);
      } catch {}
    });

    const heartbeat = setInterval(() => {
      try {
        reply.raw.write(': ping\n\n');
      } catch {}
    }, 15_000);

    req.raw.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
      try {
        reply.raw.end();
      } catch {}
    });
  });

  app.get('/api/sites/:siteId/analytics/breakdown', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'read');
    const q = req.query as Record<string, string | undefined>;
    const bounds = resolveDateBounds(q.from, q.to, q.granularity, site.timezone);
    const filters = parseFilters(q);
    const dimension = q.dimension || 'page';
    const limit = Math.min(200, Math.max(5, Number(q.limit || 50)));
    const items = services.analytics.getBreakdown(siteId, dimension, bounds, filters, limit);
    return { dimension, items };
  });

  app.get('/api/sites/:siteId/analytics/visits', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'read');
    const q = req.query as Record<string, string | undefined>;
    const bounds = resolveDateBounds(q.from, q.to, undefined, site.timezone);
    const filters = parseFilters(q);
    const page = Math.max(1, Number(q.page || 1));
    const pageSize = Math.min(100, Math.max(10, Number(q.pageSize || 25)));
    return services.analytics.getVisits(siteId, bounds, filters, page, pageSize);
  });

  app.get('/api/sites/:siteId/analytics/vitals', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'read');
    const q = req.query as Record<string, string | undefined>;
    const bounds = resolveDateBounds(q.from, q.to, undefined, site.timezone);
    const filters = parseFilters(q);
    return services.analytics.getVitals(siteId, bounds, filters);
  });

  app.get('/api/sites/:siteId/analytics/bots', async (req) => {
    const { siteId } = req.params as { siteId: string };
    const { site } = services.auth.authorizeSite(req, siteId, 'read');
    const q = req.query as Record<string, string | undefined>;
    const bounds = resolveDateBounds(q.from, q.to, undefined, site.timezone);
    return services.analytics.getBotStats(siteId, bounds);
  });
}
