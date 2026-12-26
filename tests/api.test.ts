import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { createApp } from '../server/app.js';

describe('Baize v2 Full-Stack API Integration', () => {
  let tempDir: string;
  let app: FastifyInstance;
  let cookieHeader: string;
  let demoSiteId: string;

  beforeEach(async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'baize-test-'));
    const created = await createApp({
      dataDir: tempDir,
      dbPath: join(tempDir, 'test.db'),
      keyPath: join(tempDir, 'master.key'),
      publicUrl: 'http://127.0.0.1:3000',
    });
    app = created.app;

    // 1. Setup first admin + seed demo site
    const setupRes = await app.inject({
      method: 'POST',
      url: '/api/auth/setup',
      payload: {
        name: 'Miao',
        email: 'miao@baize.dev',
        password: 'super-secure-password',
        seedDemo: true,
      },
    });
    expect(setupRes.statusCode).toBe(201);
    const body = setupRes.json() as { demoSiteId: string };
    demoSiteId = body.demoSiteId;
    const setCookie = setupRes.headers['set-cookie'];
    cookieHeader = Array.isArray(setCookie) ? setCookie[0].split(';')[0] : String(setCookie).split(';')[0];
  });

  afterEach(async () => {
    await app.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('serves health check and prevents duplicate setup', async () => {
    const health = await app.inject({ method: 'GET', url: '/healthz' });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toMatchObject({ ok: true, version: '2.0.0', storage: 'sqlite' });

    const secondSetup = await app.inject({
      method: 'POST',
      url: '/api/auth/setup',
      payload: { name: 'Other', email: 'other@baize.dev', password: 'password1234' },
    });
    expect(secondSetup.statusCode).toBe(409);
  });

  it('collects real pageviews, filters bots, and aggregates overview, breakdown, realtime, funnels, and AI', async () => {
    // Create a clean custom site
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/sites',
      headers: { cookie: cookieHeader },
      payload: { name: 'My Blog', domain: 'blog.miao.dev' },
    });
    expect(createRes.statusCode).toBe(201);
    const siteId = (createRes.json() as { site: { id: string } }).site.id;

    // Send human visit (2 pages + custom event + Web Vitals)
    const now = Date.now();
    const collectRes = await app.inject({
      method: 'POST',
      url: '/api/collect',
      headers: {
        'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/132.0.0.0 Safari/537.36',
        'x-geo-country': 'CN',
        'x-geo-region': '浙江',
        'x-geo-city': '杭州',
      },
      payload: {
        protocol_version: 2,
        site_id: siteId,
        events: [
          {
            event_id: 'ev-1',
            page_id: 'pg-1',
            ts: now - 25_000,
            type: 'pageview',
            visitor_id: 'visitor-alpha-123456',
            path: '/',
            title: 'Home',
            referrer: 'https://chatgpt.com/',
          },
          {
            event_id: 'ev-2',
            page_id: 'pg-2',
            ts: now - 10_000,
            type: 'pageview',
            visitor_id: 'visitor-alpha-123456',
            path: '/docs',
            title: 'Docs',
            referrer: 'https://blog.miao.dev/',
          },
          {
            event_id: 'ev-3',
            page_id: 'pg-2',
            ts: now - 5_000,
            type: 'event',
            event_name: 'signup',
            visitor_id: 'visitor-alpha-123456',
            path: '/docs',
            props: { plan: 'pro' },
          },
          {
            event_id: 'ev-4',
            page_id: 'pg-1',
            ts: now - 20_000,
            type: 'vitals',
            visitor_id: 'visitor-alpha-123456',
            path: '/',
            vital_name: 'LCP',
            vital_value: 1420,
          },
        ],
      },
    });
    expect(collectRes.statusCode).toBe(202);
    expect(collectRes.json()).toMatchObject({ ok: true, accepted: 4 });

    // Send AI bot hit — should be excluded from human PV and logged to bot_hits
    const botRes = await app.inject({
      method: 'POST',
      url: '/api/collect',
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; GPTBot/1.2)' },
      payload: {
        site_id: siteId,
        events: [{ type: 'pageview', path: '/docs' }],
      },
    });
    expect(botRes.statusCode).toBe(204);

    // Overview check (including Today Pulse & Annotations)
    const overviewRes = await app.inject({
      method: 'GET',
      url: `/api/sites/${siteId}/analytics/overview`,
      headers: { cookie: cookieHeader },
    });
    expect(overviewRes.statusCode).toBe(200);
    const overview = overviewRes.json() as {
      totals: { pv: number; uv: number; sessions: number; bounceRate: number };
      todayPulse: {
        todayPv: number;
        forecastTodayPv: number;
        today: { ip: number; pv: number; uv: number; sessions: number };
      };
      topReferrers: Array<{ key: string; uv: number }>;
      entryPages: Array<{ key: string; entries?: number }>;
      topSources: Array<{ key: string }>;
      topRegions: Array<{ key: string }>;
    };
    expect(overview.totals.pv).toBe(2);
    expect(overview.totals.uv).toBe(1);
    expect(overview.totals.sessions).toBe(1);
    expect(overview.totals.bounceRate).toBe(0);
    expect(overview.todayPulse.todayPv).toBeGreaterThanOrEqual(2);
    expect(overview.todayPulse.today.pv).toBeGreaterThanOrEqual(2);
    expect(overview.topReferrers.some((r) => r.key === 'chatgpt.com' && r.uv === 1)).toBe(true);
    expect(overview.entryPages[0]?.key).toBe('/');
    expect(overview.topSources.some((s) => s.key === 'ai')).toBe(true);
    expect(overview.topRegions[0]?.key).toBe('浙江');

    // Stealth 1280x1200 spider & 0-PV orphan scroll should NOT inflate human UV or lower 1-page bounce rate
    const stealthRes = await app.inject({
      method: 'POST',
      url: '/api/collect',
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/145.0.0.0 Safari/537.36',
      },
      payload: {
        site_id: siteId,
        events: [{ type: 'pageview', path: '/skills/foo', screen: '1280x1200', language: 'en-US' }],
      },
    });
    expect(stealthRes.statusCode).toBe(204);

    // Single-page reader who scrolls 50% and sends heartbeat should count as bounced (51.LA parity)
    const bounceRes = await app.inject({
      method: 'POST',
      url: '/api/collect',
      headers: {
        'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148 Safari/604.1',
      },
      payload: {
        site_id: siteId,
        events: [
          { event_id: 'ev-b1', ts: now - 15_000, type: 'pageview', visitor_id: 'visitor-beta-single-page', path: '/blog/post-1' },
          { event_id: 'ev-b2', ts: now - 12_000, type: 'event', event_name: 'scroll', visitor_id: 'visitor-beta-single-page', path: '/blog/post-1', props: { depth: 50 } },
          { event_id: 'ev-b3', ts: now - 2_000, type: 'heartbeat', visitor_id: 'visitor-beta-single-page', path: '/blog/post-1', visible_ms: 13_000 },
        ],
      },
    });
    expect(bounceRes.statusCode).toBe(202);

    const overviewAfter = (
      await app.inject({
        method: 'GET',
        url: `/api/sites/${siteId}/analytics/overview`,
        headers: { cookie: cookieHeader },
      })
    ).json() as { totals: { pv: number; uv: number; sessions: number; bounceRate: number } };
    expect(overviewAfter.totals.pv).toBe(3);
    expect(overviewAfter.totals.uv).toBe(2);
    expect(overviewAfter.totals.sessions).toBe(2);
    expect(overviewAfter.totals.bounceRate).toBe(0.5);

    // Page detail inspector check
    const detailRes = await app.inject({
      method: 'GET',
      url: `/api/sites/${siteId}/analytics/page-detail?path=/docs`,
      headers: { cookie: cookieHeader },
    });
    expect(detailRes.statusCode).toBe(200);
    expect((detailRes.json() as { totals: { pv: number } }).totals.pv).toBe(1);

    // Annotations CRUD check
    const annCreate = await app.inject({
      method: 'POST',
      url: `/api/sites/${siteId}/annotations`,
      headers: { cookie: cookieHeader },
      payload: { date: '2026-12-25', title: 'v2.1 发布', category: 'release' },
    });
    expect(annCreate.statusCode).toBe(201);
    const annList = (
      await app.inject({
        method: 'GET',
        url: `/api/sites/${siteId}/annotations`,
        headers: { cookie: cookieHeader },
      })
    ).json() as { annotations: Array<{ title: string }> };
    expect(annList.annotations.some((a) => a.title === 'v2.1 发布')).toBe(true);

    // Test Ping & Storage Usage check
    const pingRes = await app.inject({
      method: 'POST',
      url: `/api/sites/${siteId}/test-ping`,
      headers: { cookie: cookieHeader },
      payload: {},
    });
    expect(pingRes.statusCode).toBe(200);
    expect((pingRes.json() as { accepted: number }).accepted).toBe(1);

    const usageRes = await app.inject({
      method: 'GET',
      url: `/api/sites/${siteId}/privacy/usage`,
      headers: { cookie: cookieHeader },
    });
    expect(usageRes.statusCode).toBe(200);
    expect((usageRes.json() as { totalEvents: number }).totalEvents).toBeGreaterThanOrEqual(5);

    // My-IP, Scroll Depth, 4-style SVG Badge, and Hot SQLite Backup check
    const myIpRes = await app.inject({
      method: 'GET',
      url: `/api/sites/${siteId}/my-ip`,
      headers: { cookie: cookieHeader },
    });
    expect(myIpRes.statusCode).toBe(200);
    expect((myIpRes.json() as { ip: string }).ip.length).toBeGreaterThan(0);

    const scrollRes = await app.inject({
      method: 'GET',
      url: `/api/sites/${demoSiteId}/scroll-depth`,
      headers: { cookie: cookieHeader },
    });
    expect(scrollRes.statusCode).toBe(200);
    expect((scrollRes.json() as { overall: Array<{ rate: number }> }).overall).toHaveLength(4);

    const badgeRes = await app.inject({
      method: 'GET',
      url: `/api/public/badge/${demoSiteId}.svg?style=dual`,
    });
    expect(badgeRes.statusCode).toBe(200);
    expect(badgeRes.body).toContain('<svg');

    const backupRes = await app.inject({
      method: 'GET',
      url: '/api/admin/backup',
      headers: { cookie: cookieHeader },
    });
    expect(backupRes.statusCode).toBe(200);
    expect(backupRes.rawPayload.subarray(0, 15).toString('utf8')).toBe('SQLite format 3');

    // Bot log check
    const botStats = (
      await app.inject({
        method: 'GET',
        url: `/api/sites/${siteId}/analytics/bots`,
        headers: { cookie: cookieHeader },
      })
    ).json() as { aiCrawlerHits: number };
    expect(botStats.aiCrawlerHits).toBe(1);

    // Vitals check
    const vitals = (
      await app.inject({
        method: 'GET',
        url: `/api/sites/${siteId}/analytics/vitals`,
        headers: { cookie: cookieHeader },
      })
    ).json() as { summary: Array<{ metric: string; p75: number | null }> };
    expect(vitals.summary.find((v) => v.metric === 'LCP')?.p75).toBe(1420);

    // Demo site seeded data & local AI analyst check
    const aiRes = await app.inject({
      method: 'POST',
      url: `/api/sites/${demoSiteId}/ai/ask`,
      headers: { cookie: cookieHeader },
      payload: { question: '总结核心流量表现' },
    });
    expect(aiRes.statusCode).toBe(200);
    const aiBody = aiRes.json() as { assistantMessage: { content: string } };
    expect(aiBody.assistantMessage.content).toContain('白泽本地实时诊断');

    // Password-protected public share link workflow
    const shareRes = await app.inject({
      method: 'POST',
      url: `/api/sites/${demoSiteId}/shares`,
      headers: { cookie: cookieHeader },
      payload: { title: '对外展示', password: 'hello' },
    });
    expect(shareRes.statusCode).toBe(201);
    const token = (shareRes.json() as { token: string }).token;

    const lockedRes = await app.inject({ method: 'POST', url: `/api/public/shares/${token}`, payload: {} });
    expect(lockedRes.statusCode).toBe(401);

    const unlockedRes = await app.inject({
      method: 'POST',
      url: `/api/public/shares/${token}`,
      payload: { password: 'hello' },
    });
    expect(unlockedRes.statusCode).toBe(200);
    expect((unlockedRes.json() as { overview: { totals: { pv: number } } }).overview.totals.pv).toBeGreaterThan(100);
  });
});
