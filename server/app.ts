import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ZodError } from 'zod';
import { loadConfig, type AppConfig } from './config.js';
import { BaizeDatabase } from './db/database.js';
import { seedDemoSite } from './db/seed.js';
import { ensureMasterKey } from './utils/crypto.js';
import { AppError } from './utils/errors.js';
import { AuthService } from './services/auth.js';
import { CollectorService } from './services/collector.js';
import { AnalyticsService } from './services/analytics.js';
import { ConversionService } from './services/conversion.js';
import { SeoService } from './services/seo.js';
import { AiService } from './services/ai.js';
import { registerAuthRoutes } from './routes/auth.js';
import { registerSiteRoutes } from './routes/sites.js';
import { registerCollectRoutes } from './routes/collect.js';
import { registerAnalyticsRoutes } from './routes/analytics.js';
import { registerFeatureRoutes } from './routes/features.js';
import { registerGovernanceRoutes } from './routes/governance.js';

export interface AppServices {
  config: AppConfig;
  db: BaizeDatabase;
  masterKey: Buffer;
  auth: AuthService;
  collector: CollectorService;
  analytics: AnalyticsService;
  conversions: ConversionService;
  seo: SeoService;
  ai: AiService;
  seedDemo: (ownerUserId: string) => { siteId: string; eventsCreated: number };
}

export async function createApp(overrides: Partial<AppConfig> = {}): Promise<{
  app: FastifyInstance;
  services: AppServices;
}> {
  const config = loadConfig(overrides);
  const db = new BaizeDatabase(config.dbPath);
  const masterKey = ensureMasterKey(config.keyPath);

  const services: AppServices = {
    config,
    db,
    masterKey,
    auth: new AuthService(db, config),
    collector: new CollectorService(db),
    analytics: new AnalyticsService(db),
    conversions: new ConversionService(db),
    seo: new SeoService(db),
    ai: new AiService(db, masterKey),
    seedDemo: (ownerUserId: string) => seedDemoSite(db, ownerUserId),
  };

  const app = Fastify({
    logger: false,
    bodyLimit: 1024 * 1024,
    trustProxy: config.trustedProxies,
  });

  // Accept text/plain for navigator.sendBeacon payloads
  app.addContentTypeParser('text/plain', { parseAs: 'string' }, (_req, body, done) => {
    done(null, body);
  });

  await app.register(cookie);
  await app.register(cors, {
    origin: true,
    credentials: true,
  });

  // Security headers
  app.addHook('onRequest', async (_req, reply) => {
    reply
      .header('X-Content-Type-Options', 'nosniff')
      .header('Referrer-Policy', 'strict-origin-when-cross-origin')
      .header('X-Frame-Options', 'SAMEORIGIN');
  });

  // Unified error formatting
  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof ZodError) {
      const first = err.issues[0];
      return reply.code(400).send({
        error: 'VALIDATION_ERROR',
        message: first?.message || '参数校验失败',
        issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    }
    if (err instanceof AppError) {
      return reply.code(err.statusCode).send({
        error: err.code,
        message: err.message,
      });
    }
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    return reply.code(status).send({
      error: status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR',
      message: status >= 500 ? '服务内部错误，请查看日志' : (err as Error).message,
    });
  });

  app.get('/healthz', async () => {
    const siteCount = db.get<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM sites')?.cnt ?? 0;
    return {
      ok: true,
      version: '2.0.0',
      storage: 'sqlite',
      sites: siteCount,
      uptimeSeconds: Math.round(process.uptime()),
    };
  });

  // Register domain API routes
  registerAuthRoutes(app, services);
  registerSiteRoutes(app, services);
  registerCollectRoutes(app, services);
  registerAnalyticsRoutes(app, services);
  registerFeatureRoutes(app, services);
  registerGovernanceRoutes(app, services);

  // Serve built SPA static assets (hashed /assets/* immutable; HTML entrypoints no-cache)
  const webDist = resolve('dist/web');
  if (existsSync(webDist)) {
    await app.register(fastifyStatic, {
      root: webDist,
      prefix: '/',
      wildcard: false,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        } else if (filePath.includes('assets')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    });
  } else {
    const publicDir = resolve('public');
    if (existsSync(publicDir)) {
      await app.register(fastifyStatic, {
        root: publicDir,
        prefix: '/',
        wildcard: false,
      });
    }
  }

  // SPA history fallback for frontend routes
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/')) {
      return reply.code(404).send({ error: 'NOT_FOUND', message: '接口不存在' });
    }
    const indexPath = resolve('dist/web/index.html');
    if (existsSync(indexPath)) {
      return reply
        .header('Cache-Control', 'no-cache, no-store, must-revalidate')
        .type('text/html; charset=utf-8')
        .send(readFileSync(indexPath, 'utf8'));
    }
    return reply
      .code(404)
      .type('text/plain; charset=utf-8')
      .send('Baize frontend not built. Run `npm run build` or use Vite dev server (`npm run dev:web`).');
  });

  app.addHook('onClose', async () => {
    db.close();
  });

  return { app, services };
}
