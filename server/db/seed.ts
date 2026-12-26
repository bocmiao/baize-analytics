import type { BaizeDatabase } from './database.js';
import { newId, newSiteId, newToken, privacyHash } from '../utils/crypto.js';
import { defaultSiteConfig } from '../services/auth.js';

function mulberry32(seed: number) {
  return () => {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeighted<T>(rng: () => number, items: Array<[T, number]>): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rng() * total;
  for (const [val, w] of items) {
    r -= w;
    if (r <= 0) return val;
  }
  return items[0][0];
}

export function seedDemoSite(db: BaizeDatabase, ownerUserId: string): { siteId: string; eventsCreated: number } {
  const rng = mulberry32(20261225);
  const siteId = newSiteId();
  const saltSecret = newToken(24);
  const now = Date.now();

  const config = defaultSiteConfig({
    allowedHosts: ['demo.baize.dev', 'www.baize.dev'],
    vitalsEnabled: true,
    isDemo: true,
  });

  const pages: Array<[string, string, number]> = [
    ['/', '白泽统计 · 首页', 32],
    ['/docs/quickstart', '5 分钟 Docker 自托管指南', 19],
    ['/pricing', '开源协议与版本对比', 14],
    ['/blog/self-hosted-analytics-2026', '为什么独立开发者选择自托管统计', 12],
    ['/features/ai-analyst', '白泽 BYOK AI 分析师介绍', 9],
    ['/docs/tracker-api', 'Tracker JS SDK 文档', 7],
    ['/changelog', '白泽 2.0 更新日志', 5],
    ['/old-v1-guide', '404 页面不存在', 2],
  ];

  const sources: Array<
    [
      {
        channel: 'direct' | 'search' | 'ai' | 'social' | 'paid' | 'referral';
        referrer: string;
        searchEngine: string | null;
        utmSource: string | null;
        utmMedium: string | null;
        utmCampaign: string | null;
      },
      number,
    ]
  > = [
    [{ channel: 'direct', referrer: '', searchEngine: null, utmSource: null, utmMedium: null, utmCampaign: null }, 28],
    [{ channel: 'search', referrer: 'google.com', searchEngine: 'Google', utmSource: null, utmMedium: null, utmCampaign: null }, 18],
    [{ channel: 'search', referrer: 'baidu.com', searchEngine: '百度', utmSource: null, utmMedium: null, utmCampaign: null }, 12],
    [{ channel: 'search', referrer: 'bing.com', searchEngine: 'Bing', utmSource: null, utmMedium: null, utmCampaign: null }, 5],
    [{ channel: 'ai', referrer: 'chatgpt.com', searchEngine: 'ChatGPT', utmSource: 'chatgpt.com', utmMedium: 'ai', utmCampaign: null }, 8],
    [{ channel: 'ai', referrer: 'perplexity.ai', searchEngine: 'Perplexity', utmSource: null, utmMedium: null, utmCampaign: null }, 4],
    [{ channel: 'ai', referrer: 'chat.deepseek.com', searchEngine: 'DeepSeek', utmSource: null, utmMedium: null, utmCampaign: null }, 5],
    [{ channel: 'social', referrer: 'github.com', searchEngine: null, utmSource: 'github', utmMedium: 'readme', utmCampaign: 'v2_launch' }, 10],
    [{ channel: 'social', referrer: 'v2ex.com', searchEngine: null, utmSource: 'v2ex', utmMedium: 'community', utmCampaign: 'v2_launch' }, 5],
    [{ channel: 'social', referrer: 'juejin.cn', searchEngine: null, utmSource: 'juejin', utmMedium: 'article', utmCampaign: 'selfhost_guide' }, 4],
    [{ channel: 'social', referrer: 'zhihu.com', searchEngine: null, utmSource: 'zhihu', utmMedium: 'article', utmCampaign: 'selfhost_guide' }, 3],
    [{ channel: 'referral', referrer: 'ruanyifeng.com', searchEngine: null, utmSource: 'weekly', utmMedium: 'newsletter', utmCampaign: 'issue_380' }, 5],
    [{ channel: 'paid', referrer: 'ads.google.com', searchEngine: null, utmSource: 'google', utmMedium: 'cpc', utmCampaign: 'brand_2026' }, 3],
  ];

  const geos: Array<[{ country: string; region: string; city: string; isp: string }, number]> = [
    [{ country: 'CN', region: '广东', city: '深圳', isp: '中国电信' }, 18],
    [{ country: 'CN', region: '北京', city: '北京', isp: '中国联通' }, 15],
    [{ country: 'CN', region: '上海', city: '上海', isp: '中国电信' }, 14],
    [{ country: 'CN', region: '浙江', city: '杭州', isp: '中国移动' }, 12],
    [{ country: 'CN', region: '江苏', city: '南京', isp: '中国电信' }, 8],
    [{ country: 'CN', region: '四川', city: '成都', isp: '中国移动' }, 7],
    [{ country: 'CN', region: '湖北', city: '武汉', isp: '中国联通' }, 5],
    [{ country: 'CN', region: '河南', city: '洛阳', isp: '中国联通' }, 5],
    [{ country: 'CN', region: '福建', city: '厦门', isp: '中国电信' }, 4],
    [{ country: 'CN', region: '山东', city: '青岛', isp: '中国联通' }, 4],
    [{ country: 'CN', region: '陕西', city: '西安', isp: '中国电信' }, 3],
    [{ country: 'CN', region: '湖南', city: '长沙', isp: '中国移动' }, 3],
    [{ country: 'CN', region: '重庆', city: '重庆', isp: '中国电信' }, 3],
    [{ country: 'CN', region: '安徽', city: '合肥', isp: '中国电信' }, 2],
    [{ country: 'CN', region: '辽宁', city: '大连', isp: '中国联通' }, 2],
    [{ country: 'US', region: 'California', city: 'San Francisco', isp: 'Cloudflare' }, 6],
    [{ country: 'JP', region: 'Tokyo', city: 'Tokyo', isp: 'NTT' }, 3],
    [{ country: 'SG', region: 'Singapore', city: 'Singapore', isp: 'Singtel' }, 3],
    [{ country: 'DE', region: 'Hesse', city: 'Frankfurt', isp: 'Deutsche Telekom' }, 2],
    [{ country: 'HK', region: '香港', city: '香港', isp: 'PCCW' }, 3],
  ];

  const techProfiles: Array<
    [{ device: 'desktop' | 'mobile' | 'tablet'; browser: string; os: string; screen: string; lang: string }, number]
  > = [
    [{ device: 'desktop', browser: 'Chrome', os: 'macOS', screen: '1728x1117', lang: 'zh-CN' }, 28],
    [{ device: 'desktop', browser: 'Chrome', os: 'Windows', screen: '1920x1080', lang: 'zh-CN' }, 26],
    [{ device: 'desktop', browser: 'Edge', os: 'Windows', screen: '2560x1440', lang: 'zh-CN' }, 11],
    [{ device: 'desktop', browser: 'Safari', os: 'macOS', screen: '1440x900', lang: 'zh-CN' }, 8],
    [{ device: 'desktop', browser: 'Firefox', os: 'Linux', screen: '1920x1080', lang: 'en-US' }, 4],
    [{ device: 'mobile', browser: 'Mobile Safari', os: 'iOS', screen: '390x844', lang: 'zh-CN' }, 13],
    [{ device: 'mobile', browser: 'Chrome', os: 'Android', screen: '412x915', lang: 'zh-CN' }, 8],
    [{ device: 'tablet', browser: 'Safari', os: 'iPadOS', screen: '1024x1366', lang: 'zh-CN' }, 2],
  ];

  let eventsCreated = 0;

  db.transaction(() => {
    db.run(
      `INSERT INTO sites(id, name, domain, timezone, privacy_mode, retention_days, salt_secret, tags_json, config_json, last_event_at, created_at)
       VALUES (?, ?, ?, 'Asia/Shanghai', 'standard', 365, ?, ?, ?, ?, ?)`,
      siteId,
      '白泽演示站 · Baize Docs',
      'demo.baize.dev',
      saltSecret,
      JSON.stringify(['官方演示', '开源项目']),
      JSON.stringify(config),
      now,
      now - 35 * 86_400_000,
    );

    db.run(
      'INSERT INTO site_members(site_id, user_id, role, created_at) VALUES (?, ?, ?, ?)',
      siteId,
      ownerUserId,
      'owner',
      now,
    );

    // Pre-create reusable visitor pool so retention & returning visitors look organic
    const visitorPool = Array.from({ length: 280 }, (_, idx) => ({
      hash: privacyHash(saltSecret, 'visitor', `demo-visitor-${idx}`),
      ipHash: privacyHash(saltSecret, 'ip', `demo-ip-${idx % 210}`),
      maskedIp: `${112 + (idx % 90)}.${18 + (idx % 180)}.${40 + (idx % 150)}.0/24`,
      geo: pickWeighted(rng, geos),
      tech: pickWeighted(rng, techProfiles),
      firstDay: Math.floor(rng() * 28),
    }));

    const insertEvent = db.raw.prepare(
      `INSERT INTO events(
        id, site_id, ts, event_type, event_name, visitor_hash, session_id, page_id,
        is_new_visitor, path, title, referrer_host, channel, search_engine,
        utm_source, utm_medium, utm_campaign, utm_term, utm_content,
        country, region, city, isp, device, browser, browser_version, os, os_version,
        screen, language, ip_hash, masked_ip, visible_ms, vital_name, vital_value,
        revenue, currency, user_id_hash, props_json
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, NULL, NULL,
        ?, ?, ?, ?, ?, ?, '132', ?, '15',
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, NULL, ?
      )`,
    );

    const seenVisitors = new Set<string>();

    // Generate 60 days of sessions with an organic upward growth trend so 30D comparison has a realistic baseline
    for (let daysAgo = 59; daysAgo >= 0; daysAgo--) {
      const dayBase = now - daysAgo * 86_400_000;
      const growthFactor = 0.62 + ((60 - daysAgo) / 60) * 0.56;
      const weekdayDip = daysAgo % 7 === 5 || daysAgo % 7 === 6 ? 0.82 : 1.0;
      const baseSessions = daysAgo === 0 ? 18 : 30;
      const sessionsToday = Math.round((baseSessions + rng() * 11) * growthFactor * weekdayDip);

      for (let sIdx = 0; sIdx < sessionsToday; sIdx++) {
        // Choose realistic daytime hour bias
        const hourOffset =
          daysAgo === 0
            ? Math.floor(rng() * 12) * 3_600_000 + Math.floor(rng() * 3_600_000)
            : Math.floor((8 + rng() * 15) * 3_600_000);
        const startTs = Math.min(now - 5_000, dayBase - (daysAgo === 0 ? hourOffset : 0) + (daysAgo === 0 ? 0 : hourOffset - 12 * 3_600_000));

        const visitor = visitorPool[Math.floor(rng() * visitorPool.length)];
        const isNew = seenVisitors.has(visitor.hash) ? 0 : 1;
        seenVisitors.add(visitor.hash);

        const sessionId = newId();
        const src = pickWeighted(rng, sources);
        const pageCount = rng() < 0.34 ? 1 : rng() < 0.72 ? 2 : rng() < 0.9 ? 3 : 4;
        let currentTs = startTs;

        // Pick coherent user journey
        const journey: Array<[string, string]> = [];
        const [firstPath, firstTitle] = pickWeighted(
          rng,
          pages.map(([p, t, w]) => [[p, t] as [string, string], w]),
        );
        journey.push([firstPath, firstTitle]);
        if (pageCount >= 2) {
          journey.push(
            firstPath === '/'
              ? rng() < 0.55
                ? ['/docs/quickstart', '5 分钟 Docker 自托管指南']
                : ['/pricing', '开源协议与版本对比']
              : ['/docs/tracker-api', 'Tracker JS SDK 文档'],
          );
        }
        if (pageCount >= 3) {
          journey.push(
            rng() < 0.5
              ? ['/features/ai-analyst', '白泽 BYOK AI 分析师介绍']
              : ['/changelog', '白泽 2.0 更新日志'],
          );
        }
        if (pageCount >= 4) {
          journey.push(['/pricing', '开源协议与版本对比']);
        }

        for (let pIdx = 0; pIdx < journey.length; pIdx++) {
          const [path, title] = journey[pIdx];
          const pageId = newId();
          const is404 = path === '/old-v1-guide';
          insertEvent.run(
            newId(), siteId, currentTs, 'pageview', null, visitor.hash, sessionId, pageId,
            isNew, path, title, src.referrer, src.channel, src.searchEngine,
            src.utmSource, src.utmMedium, src.utmCampaign,
            visitor.geo.country, visitor.geo.region, visitor.geo.city, visitor.geo.isp,
            visitor.tech.device, visitor.tech.browser, visitor.tech.os,
            visitor.tech.screen, visitor.tech.lang, visitor.ipHash, visitor.maskedIp,
            0, null, null, 0, null, is404 ? JSON.stringify({ status: 404 }) : '{}',
          );
          eventsCreated++;

          // Dwell heartbeat (non-bounced)
          const dwellMs = pageCount === 1 && rng() < 0.65 ? 0 : Math.round((14 + rng() * 95) * 1000);
          if (dwellMs > 0) {
            insertEvent.run(
              newId(), siteId, currentTs + dwellMs, 'heartbeat', null, visitor.hash, sessionId, pageId,
              isNew, path, title, src.referrer, src.channel, src.searchEngine,
              src.utmSource, src.utmMedium, src.utmCampaign,
              visitor.geo.country, visitor.geo.region, visitor.geo.city, visitor.geo.isp,
              visitor.tech.device, visitor.tech.browser, visitor.tech.os,
              visitor.tech.screen, visitor.tech.lang, visitor.ipHash, visitor.maskedIp,
              dwellMs, null, null, 0, null, '{}',
            );
            eventsCreated++;
          }

          // Web Vitals on sample of pageviews
          if (pIdx === 0 && rng() < 0.32) {
            const vitals: Array<[string, number]> = [
              ['LCP', Math.round(1100 + rng() * 1650)],
              ['INP', Math.round(45 + rng() * 140)],
              ['CLS', Number((0.01 + rng() * 0.09).toFixed(3))],
              ['TTFB', Math.round(140 + rng() * 480)],
              ['FCP', Math.round(620 + rng() * 920)],
            ];
            for (const [vName, vVal] of vitals) {
              insertEvent.run(
                newId(), siteId, currentTs + 600, 'vitals', null, visitor.hash, sessionId, pageId,
                isNew, path, title, src.referrer, src.channel, src.searchEngine,
                src.utmSource, src.utmMedium, src.utmCampaign,
                visitor.geo.country, visitor.geo.region, visitor.geo.city, visitor.geo.isp,
                visitor.tech.device, visitor.tech.browser, visitor.tech.os,
                visitor.tech.screen, visitor.tech.lang, visitor.ipHash, visitor.maskedIp,
                0, vName, vVal, 0, null, '{}',
              );
              eventsCreated++;
            }
          }

    // Scroll depth milestones on multi-section docs & blog articles
          if ((path.startsWith('/docs') || path.startsWith('/blog') || path === '/') && dwellMs > 0) {
            const maxDepth = rng() < 0.2 ? 25 : rng() < 0.48 ? 50 : rng() < 0.76 ? 75 : 100;
            for (const d of [25, 50, 75, 100]) {
              if (d <= maxDepth) {
                insertEvent.run(
                  newId(), siteId, currentTs + 3000 + d * 40, 'event', 'scroll', visitor.hash, sessionId, pageId,
                  isNew, path, title, src.referrer, src.channel, src.searchEngine,
                  src.utmSource, src.utmMedium, src.utmCampaign,
                  visitor.geo.country, visitor.geo.region, visitor.geo.city, visitor.geo.isp,
                  visitor.tech.device, visitor.tech.browser, visitor.tech.os,
                  visitor.tech.screen, visitor.tech.lang, visitor.ipHash, visitor.maskedIp,
                  0, null, null, 0, null, JSON.stringify({ depth: d }),
                );
                eventsCreated++;
              }
            }
          }

          // Meaningful custom events
          if (path === '/docs/quickstart' && rng() < 0.42) {
            insertEvent.run(
              newId(), siteId, currentTs + 8000, 'event', 'copy_snippet', visitor.hash, sessionId, pageId,
              isNew, path, title, src.referrer, src.channel, src.searchEngine,
              src.utmSource, src.utmMedium, src.utmCampaign,
              visitor.geo.country, visitor.geo.region, visitor.geo.city, visitor.geo.isp,
              visitor.tech.device, visitor.tech.browser, visitor.tech.os,
              visitor.tech.screen, visitor.tech.lang, visitor.ipHash, visitor.maskedIp,
              0, null, null, 0, null, JSON.stringify({ method: rng() < 0.65 ? 'docker' : '1panel' }),
            );
            eventsCreated++;
          }
          if (path === '/pricing' && rng() < 0.28) {
            insertEvent.run(
              newId(), siteId, currentTs + 12000, 'event', 'signup', visitor.hash, sessionId, pageId,
              isNew, path, title, src.referrer, src.channel, src.searchEngine,
              src.utmSource, src.utmMedium, src.utmCampaign,
              visitor.geo.country, visitor.geo.region, visitor.geo.city, visitor.geo.isp,
              visitor.tech.device, visitor.tech.browser, visitor.tech.os,
              visitor.tech.screen, visitor.tech.lang, visitor.ipHash, visitor.maskedIp,
              0, null, null, 0, null, JSON.stringify({ plan: rng() < 0.7 ? 'selfhost' : 'team' }),
            );
            eventsCreated++;
          }
          if (rng() < 0.08) {
            const isDl = rng() < 0.45;
            insertEvent.run(
              newId(), siteId, currentTs + 5000, 'event', isDl ? 'download' : 'outbound', visitor.hash, sessionId, pageId,
              isNew, path, title, src.referrer, src.channel, src.searchEngine,
              src.utmSource, src.utmMedium, src.utmCampaign,
              visitor.geo.country, visitor.geo.region, visitor.geo.city, visitor.geo.isp,
              visitor.tech.device, visitor.tech.browser, visitor.tech.os,
              visitor.tech.screen, visitor.tech.lang, visitor.ipHash, visitor.maskedIp,
              0, null, null, 0, null,
              JSON.stringify(
                isDl
                  ? { url: 'https://demo.baize.dev/releases/baize-v2.tar.gz', file: 'baize-v2.tar.gz' }
                  : { url: 'https://github.com/bocmiao/baize-analytics', host: 'github.com' },
              ),
            );
            eventsCreated++;
          }

          currentTs += Math.max(12_000, dwellMs + 4_000);
        }
      }
    }

    // Add lively realtime traffic within the last 28 minutes (balanced volume so today's curve stays organic)
    for (let i = 0; i < 16; i++) {
      const ts = now - Math.floor(rng() * 27 * 60_000);
      const visitor = visitorPool[i % 24];
      const sessionId = newId();
      const [path, title] = pickWeighted(
        rng,
        pages.slice(0, 6).map(([p, t, w]) => [[p, t] as [string, string], w]),
      );
      const src = pickWeighted(rng, sources);
      insertEvent.run(
        newId(), siteId, ts, 'pageview', null, visitor.hash, sessionId, newId(),
        0, path, title, src.referrer, src.channel, src.searchEngine,
        src.utmSource, src.utmMedium, src.utmCampaign,
        visitor.geo.country, visitor.geo.region, visitor.geo.city, visitor.geo.isp,
        visitor.tech.device, visitor.tech.browser, visitor.tech.os,
        visitor.tech.screen, visitor.tech.lang, visitor.ipHash, visitor.maskedIp,
        0, null, null, 0, null, '{}',
      );
      eventsCreated++;
    }

    // Seed bot & AI crawler hits
    const bots: Array<[string, 'ai' | 'search' | 'bot', string, number]> = [
      ['OpenAI / GPTBot', 'ai', 'Mozilla/5.0 AppleWebKit/537.36 (compatible; GPTBot/1.2)', 26],
      ['Anthropic / ClaudeBot', 'ai', 'Mozilla/5.0 (compatible; ClaudeBot/1.0)', 19],
      ['PerplexityBot', 'ai', 'Mozilla/5.0 (compatible; PerplexityBot/1.0)', 14],
      ['Googlebot', 'search', 'Mozilla/5.0 (compatible; Googlebot/2.1)', 34],
      ['Baiduspider', 'search', 'Mozilla/5.0 (compatible; Baiduspider/2.0)', 22],
      ['Bingbot', 'search', 'Mozilla/5.0 (compatible; bingbot/2.0)', 16],
      ['UptimeRobot', 'bot', 'Mozilla/5.0 (compatible; UptimeRobot/2.0)', 12],
    ];
    const insertBot = db.raw.prepare(
      'INSERT INTO bot_hits(id, site_id, ts, bot_name, category, path, user_agent, masked_ip) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    );
    for (let i = 0; i < 145; i++) {
      const [botName, cat, ua] = pickWeighted(rng, bots.map((b) => [b, b[3]]));
      const [path] = pages[Math.floor(rng() * 7)];
      insertBot.run(
        newId(),
        siteId,
        now - Math.floor(rng() * 14 * 86_400_000),
        botName,
        cat,
        path,
        ua,
        `${66 + (i % 40)}.249.${64 + (i % 30)}.0/24`,
      );
    }

    // Seed Goals
    db.run(
      'INSERT INTO goals(id, site_id, name, type, match_value, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      newId(), siteId, '复制部署追踪代码', 'event', 'copy_snippet', now - 10 * 86_400_000,
    );
    db.run(
      'INSERT INTO goals(id, site_id, name, type, match_value, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      newId(), siteId, '完成账号注册', 'event', 'signup', now - 10 * 86_400_000,
    );
    db.run(
      'INSERT INTO goals(id, site_id, name, type, match_value, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      newId(), siteId, '浏览快速上手文档', 'pageview', '/docs/quickstart', now - 10 * 86_400_000,
    );

    // Seed Funnel
    db.run(
      'INSERT INTO funnels(id, site_id, name, steps_json, created_at) VALUES (?, ?, ?, ?, ?)',
      newId(),
      siteId,
      '开源访客 → 文档部署转化漏斗',
      JSON.stringify([
        { label: '进入首页', type: 'pageview', matchValue: '/' },
        { label: '查看快速上手', type: 'pageview', matchValue: '/docs/quickstart' },
        { label: '复制安装代码', type: 'event', matchValue: 'copy_snippet' },
      ]),
      now - 10 * 86_400_000,
    );

    // Seed UTM Campaigns
    db.run(
      `INSERT INTO campaigns(id, site_id, name, target_url, utm_source, utm_medium, utm_campaign, utm_term, utm_content, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, '', '', ?)`,
      newId(), siteId, 'GitHub README v2 发布', 'https://demo.baize.dev/', 'github', 'readme', 'v2_launch', now - 8 * 86_400_000,
    );
    db.run(
      `INSERT INTO campaigns(id, site_id, name, target_url, utm_source, utm_medium, utm_campaign, utm_term, utm_content, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, '', '', ?)`,
      newId(), siteId, '掘金自托管实战长文', 'https://demo.baize.dev/docs/quickstart', 'juejin', 'article', 'selfhost_guide', now - 5 * 86_400_000,
    );

    // Seed Directory Rules
    db.run('INSERT INTO directory_rules(id, site_id, name, prefix, created_at) VALUES (?, ?, ?, ?, ?)', newId(), siteId, '使用文档中心', '/docs', now);
    db.run('INSERT INTO directory_rules(id, site_id, name, prefix, created_at) VALUES (?, ?, ?, ?, ?)', newId(), siteId, '技术博客专栏', '/blog', now);
    db.run('INSERT INTO directory_rules(id, site_id, name, prefix, created_at) VALUES (?, ?, ?, ?, ?)', newId(), siteId, '核心功能介绍', '/features', now);

    // Seed timeline milestone annotations
    const shiftIso = (daysAgo: number) => new Date(now - daysAgo * 86_400_000).toISOString().slice(0, 10);
    db.run(
      'INSERT INTO annotations(id, site_id, date, title, category, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      newId(), siteId, shiftIso(22), '白泽 2.0 公测上线', 'release', now - 22 * 86_400_000,
    );
    db.run(
      'INSERT INTO annotations(id, site_id, date, title, category, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      newId(), siteId, shiftIso(11), '技术周刊与掘金推荐', 'campaign', now - 11 * 86_400_000,
    );
    db.run(
      'INSERT INTO annotations(id, site_id, date, title, category, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      newId(), siteId, shiftIso(3), '文档 SEO 与首屏加速优化', 'release', now - 3 * 86_400_000,
    );

    // Seed an earlier historical SEO scan so users can compare score progression (+8 pts)
    db.run(
      `INSERT INTO seo_scans(id, site_id, target_url, score, pages_scanned, has_robots_txt, has_sitemap_xml, result_json, created_at)
       VALUES (?, ?, ?, 81, 5, 1, 0, ?, ?)`,
      newId(),
      siteId,
      'https://demo.baize.dev/',
      JSON.stringify({
        pages: [
          {
            url: 'https://demo.baize.dev/',
            path: '/',
            statusCode: 200,
            loadMs: 412,
            title: '白泽统计 Baize',
            titleLength: 10,
            metaDescription: '',
            metaDescriptionLength: 0,
            h1Count: 1,
            h1Text: '白泽自托管网站统计',
            canonical: '',
            hasViewport: true,
            hasOgTitle: false,
            hasOgDescription: false,
            imagesTotal: 6,
            imagesMissingAlt: 3,
            internalLinks: 14,
            externalLinks: 3,
            wordCount: 740,
            score: 81,
          },
        ],
        issues: [
          { severity: 'warning', code: 'SITEMAP_MISSING', title: '未检测到 sitemap.xml', description: '建议补充 XML 站点地图以加快收录。', url: 'https://demo.baize.dev/sitemap.xml' },
          { severity: 'warning', code: 'MISSING_META_DESC', title: '首页缺少 Meta Description', description: '补充 60–155 字核心产品摘要。', url: 'https://demo.baize.dev/' },
        ],
      }),
      now - 9 * 86_400_000,
    );

    // Seed one realistic SEO Scan
    db.run(
      `INSERT INTO seo_scans(id, site_id, target_url, score, pages_scanned, has_robots_txt, has_sitemap_xml, result_json, created_at)
       VALUES (?, ?, ?, 89, 5, 1, 1, ?, ?)`,
      newId(),
      siteId,
      'https://demo.baize.dev/',
      JSON.stringify({
        pages: [
          {
            url: 'https://demo.baize.dev/',
            path: '/',
            statusCode: 200,
            loadMs: 184,
            title: '白泽统计 Baize — 自托管开源网站分析与 AI 洞察平台',
            titleLength: 29,
            metaDescription: '永久免费、开箱即用的自托管网站访问统计、SEO 健康体检与 BYOK AI 分析平台。',
            metaDescriptionLength: 40,
            h1Count: 1,
            h1Text: '把网站流量洞察，牢牢握在自己手中',
            canonical: 'https://demo.baize.dev/',
            hasViewport: true,
            hasOgTitle: true,
            hasOgDescription: true,
            imagesTotal: 6,
            imagesMissingAlt: 0,
            internalLinks: 18,
            externalLinks: 4,
            wordCount: 920,
            score: 96,
          },
          {
            url: 'https://demo.baize.dev/docs/quickstart',
            path: '/docs/quickstart',
            statusCode: 200,
            loadMs: 226,
            title: '5 分钟 Docker 与 1Panel 自托管指南 — 白泽统计',
            titleLength: 27,
            metaDescription: '单容器开箱即用，无需复杂数据库配置，快速上线白泽统计。',
            metaDescriptionLength: 28,
            h1Count: 1,
            h1Text: '快速开始',
            canonical: 'https://demo.baize.dev/docs/quickstart',
            hasViewport: true,
            hasOgTitle: true,
            hasOgDescription: false,
            imagesTotal: 4,
            imagesMissingAlt: 1,
            internalLinks: 12,
            externalLinks: 3,
            wordCount: 1450,
            score: 88,
          },
          {
            url: 'https://demo.baize.dev/blog/self-hosted-analytics-2026',
            path: '/blog/self-hosted-analytics-2026',
            statusCode: 200,
            loadMs: 312,
            title: '为什么独立开发者都在转向自托管网站分析',
            titleLength: 19,
            metaDescription: '',
            metaDescriptionLength: 0,
            h1Count: 1,
            h1Text: '为什么独立开发者都在转向自托管网站分析',
            canonical: '',
            hasViewport: true,
            hasOgTitle: true,
            hasOgDescription: true,
            imagesTotal: 5,
            imagesMissingAlt: 2,
            internalLinks: 9,
            externalLinks: 6,
            wordCount: 2180,
            score: 79,
          },
        ],
        issues: [
          { severity: 'pass', code: 'ROBOTS_OK', title: '已配置 robots.txt', description: '搜索引擎与 AI 爬虫可正常读取抓取策略。', url: 'https://demo.baize.dev/robots.txt' },
          { severity: 'pass', code: 'SITEMAP_OK', title: '已发现 XML 站点地图', description: 'sitemap.xml 格式规范，包含全部核心文档路径。', url: 'https://demo.baize.dev/sitemap.xml' },
          { severity: 'warning', code: 'MISSING_META_DESC', title: '缺少 Meta Description (/blog/self-hosted-analytics-2026)', description: '补充 60–155 字精准摘要可提高搜索结果点击率。', url: 'https://demo.baize.dev/blog/self-hosted-analytics-2026' },
          { severity: 'warning', code: 'MISSING_CANONICAL', title: '未设置 Canonical 规范链接 (/blog/self-hosted-analytics-2026)', description: '建议声明规范 URL，防止带 UTM 参数分享导致重复收录。', url: 'https://demo.baize.dev/blog/self-hosted-analytics-2026' },
          { severity: 'warning', code: 'IMG_MISSING_ALT', title: '3 张文档配图缺少 alt 描述文本', description: '为插图添加语义化 alt 属性可改善无障碍访问与图片搜索表现。', url: 'https://demo.baize.dev/docs/quickstart' },
        ],
      }),
      now - 2 * 3_600_000,
    );
  });

  return { siteId, eventsCreated };
}
