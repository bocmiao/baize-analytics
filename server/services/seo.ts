import * as cheerio from 'cheerio';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import type { BaizeDatabase } from '../db/database.js';
import type { SeoIssue, SeoPageAudit, SeoScanRecord } from '../../shared/types.js';
import { newId } from '../utils/crypto.js';
import { badRequest } from '../utils/errors.js';

function isPrivateIp(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/, '');
  if (clean === '::1' || clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) {
    return true;
  }
  const parts = clean.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n))) return false;
  if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
  if (parts[0] === 169 && parts[1] === 254) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  return false;
}

async function assertSafePublicUrl(urlStr: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(urlStr);
  } catch {
    throw badRequest('请输入有效的网站地址（含 https:// 或 http://）');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw badRequest('仅支持 http 或 https 协议');
  }
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    throw badRequest('出于安全限制，不允许扫描内网或本机地址');
  }
  if (isIP(host)) {
    if (isPrivateIp(host)) throw badRequest('不允许扫描私有内网 IP 地址');
  } else {
    try {
      const resolved = await lookup(host, { all: true });
      if (resolved.some((r) => isPrivateIp(r.address))) {
        throw badRequest('目标域名解析到了私有内网地址，已阻止扫描');
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('阻止扫描')) throw err;
    }
  }
  return url;
}

async function fetchPage(url: string, timeoutMs = 8000): Promise<{ status: number; html: string; loadMs: number; ok: boolean }> {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'BaizeSEOAuditor/2.0 (+https://github.com/bocmiao/baize-analytics)',
        Accept: 'text/html,application/xhtml+xml,text/plain,*/*',
      },
    });
    const text = await res.text();
    return { status: res.status, html: text.slice(0, 500_000), loadMs: Date.now() - start, ok: res.ok };
  } catch {
    return { status: 0, html: '', loadMs: Date.now() - start, ok: false };
  } finally {
    clearTimeout(timer);
  }
}

export class SeoService {
  constructor(private readonly db: BaizeDatabase) {}

  listScans(siteId: string): SeoScanRecord[] {
    const rows = this.db.all<{
      id: string;
      site_id: string;
      target_url: string;
      score: number;
      pages_scanned: number;
      has_robots_txt: number;
      has_sitemap_xml: number;
      result_json: string;
      created_at: number;
    }>('SELECT * FROM seo_scans WHERE site_id = ? ORDER BY created_at DESC LIMIT 20', siteId);

    return rows.map((r) => {
      const parsed = JSON.parse(r.result_json || '{}') as {
        pages?: SeoPageAudit[];
        issues?: SeoIssue[];
      };
      const issues = parsed.issues ?? [];
      return {
        id: r.id,
        siteId: r.site_id,
        targetUrl: r.target_url,
        score: r.score,
        pagesScanned: r.pages_scanned,
        hasRobotsTxt: Boolean(r.has_robots_txt),
        hasSitemapXml: Boolean(r.has_sitemap_xml),
        criticalCount: issues.filter((i) => i.severity === 'critical').length,
        warningCount: issues.filter((i) => i.severity === 'warning').length,
        passedCount: issues.filter((i) => i.severity === 'pass').length,
        pages: parsed.pages ?? [],
        issues,
        createdAt: new Date(r.created_at).toISOString(),
      };
    });
  }

  async runScan(siteId: string, domainOrUrl: string, maxPages = 6): Promise<SeoScanRecord> {
    const normalizedInput = /^https?:\/\//i.test(domainOrUrl)
      ? domainOrUrl
      : `https://${domainOrUrl}`;
    const rootUrl = await assertSafePublicUrl(normalizedInput);
    const origin = rootUrl.origin;

    const [robotsRes, sitemapRes] = await Promise.all([
      fetchPage(`${origin}/robots.txt`, 5000),
      fetchPage(`${origin}/sitemap.xml`, 5000),
    ]);
    const hasRobotsTxt = robotsRes.ok && robotsRes.html.trim().length > 0;
    const hasSitemapXml = sitemapRes.ok && /<(urlset|sitemapindex)/i.test(sitemapRes.html);

    const visited = new Set<string>();
    const queue: string[] = [rootUrl.href];
    const pages: SeoPageAudit[] = [];
    const issues: SeoIssue[] = [];

    if (hasRobotsTxt) {
      issues.push({
        severity: 'pass',
        code: 'ROBOTS_OK',
        title: '已配置 robots.txt',
        description: '搜索引擎爬虫可以正常获取站点抓取规则。',
        url: `${origin}/robots.txt`,
      });
    } else {
      issues.push({
        severity: 'warning',
        code: 'ROBOTS_MISSING',
        title: '缺少 robots.txt 文件',
        description: '建议在根目录添加 robots.txt 并声明 Sitemap 地址，引导搜索引擎高效抓取。',
        url: `${origin}/robots.txt`,
      });
    }

    if (hasSitemapXml) {
      issues.push({
        severity: 'pass',
        code: 'SITEMAP_OK',
        title: '已发现 XML 站点地图',
        description: '站点提供标准 sitemap.xml，有助于新页面快速收录。',
        url: `${origin}/sitemap.xml`,
      });
    } else {
      issues.push({
        severity: 'warning',
        code: 'SITEMAP_MISSING',
        title: '未检测到 sitemap.xml',
        description: '添加自动更新的 sitemap.xml 可显著提升搜索引擎对深层页面的索引效率。',
        url: `${origin}/sitemap.xml`,
      });
    }

    while (queue.length > 0 && pages.length < maxPages) {
      const currentUrl = queue.shift()!;
      if (visited.has(currentUrl)) continue;
      visited.add(currentUrl);

      const res = await fetchPage(currentUrl, 8000);
      const parsedUrl = new URL(currentUrl);
      const pagePath = parsedUrl.pathname || '/';

      if (!res.status) {
        issues.push({
          severity: 'critical',
          code: 'FETCH_FAILED',
          title: `页面无法访问 (${pagePath})`,
          description: '请求超时或连接失败，请检查服务器可达性与 SSL 证书配置。',
          url: currentUrl,
        });
        continue;
      }

      const $ = cheerio.load(res.html);
      const title = $('title').first().text().trim();
      const metaDescription = $('meta[name="description"]').attr('content')?.trim() ?? '';
      const h1Els = $('h1');
      const h1Count = h1Els.length;
      const h1Text = h1Els.first().text().trim();
      const canonical = $('link[rel="canonical"]').attr('href')?.trim() ?? '';
      const hasViewport = Boolean($('meta[name="viewport"]').attr('content'));
      const hasOgTitle = Boolean($('meta[property="og:title"]').attr('content'));
      const hasOgDescription = Boolean($('meta[property="og:description"]').attr('content'));

      const imgs = $('img');
      const imagesTotal = imgs.length;
      let imagesMissingAlt = 0;
      imgs.each((_, el) => {
        if (!$(el).attr('alt')?.trim()) imagesMissingAlt++;
      });

      let internalLinks = 0;
      let externalLinks = 0;
      $('a[href]').each((_, el) => {
        const href = $(el).attr('href');
        if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('javascript:')) return;
        try {
          const resolved = new URL(href, currentUrl);
          if (resolved.origin === origin) {
            internalLinks++;
            const clean = `${resolved.origin}${resolved.pathname}`;
            if (!visited.has(clean) && !queue.includes(clean) && !/\.(png|jpg|jpeg|webp|svg|pdf|zip|css|js)$/i.test(resolved.pathname)) {
              queue.push(clean);
            }
          } else if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
            externalLinks++;
          }
        } catch {}
      });

      const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
      const wordCount = bodyText.length;

      let pageScore = 100;
      if (res.status >= 400) {
        pageScore -= 45;
        issues.push({
          severity: 'critical',
          code: 'HTTP_ERROR',
          title: `HTTP ${res.status} 错误页面`,
          description: `页面 ${pagePath} 返回异常状态码 ${res.status}，影响收录与用户体验。`,
          url: currentUrl,
        });
      }
      if (!title) {
        pageScore -= 20;
        issues.push({
          severity: 'critical',
          code: 'MISSING_TITLE',
          title: `缺少 <title> 标题 (${pagePath})`,
          description: '每个页面都应包含唯一且表意清晰的标题（建议 15–60 字符）。',
          url: currentUrl,
        });
      } else if (title.length < 10 || title.length > 65) {
        pageScore -= 8;
        issues.push({
          severity: 'warning',
          code: 'TITLE_LENGTH',
          title: `页面标题长度欠佳 (${title.length} 字符)`,
          description: `页面 ${pagePath} 标题过短或过长，搜索结果展示时可能被截断或缺乏关键词。`,
          url: currentUrl,
        });
      }

      if (!metaDescription) {
        pageScore -= 12;
        issues.push({
          severity: 'warning',
          code: 'MISSING_META_DESC',
          title: `缺少 Meta Description (${pagePath})`,
          description: '补充 60–155 字的精准摘要可有效提高搜索结果点击率（CTR）。',
          url: currentUrl,
        });
      }

      if (h1Count === 0) {
        pageScore -= 12;
        issues.push({
          severity: 'warning',
          code: 'MISSING_H1',
          title: `缺少主标题 H1 (${pagePath})`,
          description: '使用唯一的 H1 标签明确页面主题层级。',
          url: currentUrl,
        });
      } else if (h1Count > 1) {
        pageScore -= 5;
        issues.push({
          severity: 'warning',
          code: 'MULTIPLE_H1',
          title: `存在多个 H1 标签 (${h1Count} 个)`,
          description: `建议页面 ${pagePath} 仅保留一个 H1 作为主标题，子标题改用 H2/H3。`,
          url: currentUrl,
        });
      }

      if (!canonical) {
        pageScore -= 6;
        issues.push({
          severity: 'warning',
          code: 'MISSING_CANONICAL',
          title: `未设置 Canonical 规范链接 (${pagePath})`,
          description: '添加 rel="canonical" 可避免带参数 URL 造成重复收录分散权重。',
          url: currentUrl,
        });
      }

      if (!hasViewport) {
        pageScore -= 10;
        issues.push({
          severity: 'critical',
          code: 'MISSING_VIEWPORT',
          title: `缺少移动端 Viewport 声明 (${pagePath})`,
          description: '未声明 viewport 会导致移动端排版缩放异常，影响移动优先索引评分。',
          url: currentUrl,
        });
      }

      if (!hasOgTitle || !hasOgDescription) {
        pageScore -= 4;
        issues.push({
          severity: 'warning',
          code: 'MISSING_OG',
          title: `社交分享 Open Graph 标签不完整 (${pagePath})`,
          description: '补充 og:title / og:description / og:image 可优化在微信、X、Slack 分享时的卡片预览。',
          url: currentUrl,
        });
      }

      if (imagesMissingAlt > 0) {
        pageScore -= Math.min(10, imagesMissingAlt * 2);
        issues.push({
          severity: 'warning',
          code: 'IMG_MISSING_ALT',
          title: `${imagesMissingAlt} 张图片缺少 alt 属性 (${pagePath})`,
          description: '为图片补充语义化 alt 文本可提升无障碍体验与图片搜索收录。',
          url: currentUrl,
        });
      }

      if (res.loadMs > 1800) {
        pageScore -= 8;
        issues.push({
          severity: 'warning',
          code: 'SLOW_TTFB',
          title: `页面响应较慢 (${res.loadMs} ms)`,
          description: `页面 ${pagePath} 服务端响应偏慢，建议启用 CDN 边缘缓存或压缩静态资源。`,
          url: currentUrl,
        });
      }

      pages.push({
        url: currentUrl,
        path: pagePath,
        statusCode: res.status,
        loadMs: res.loadMs,
        title,
        titleLength: title.length,
        metaDescription,
        metaDescriptionLength: metaDescription.length,
        h1Count,
        h1Text,
        canonical,
        hasViewport,
        hasOgTitle,
        hasOgDescription,
        imagesTotal,
        imagesMissingAlt,
        internalLinks,
        externalLinks,
        wordCount,
        score: Math.max(0, Math.min(100, pageScore)),
      });
    }

    const avgPageScore = pages.length
      ? Math.round(pages.reduce((sum, p) => sum + p.score, 0) / pages.length)
      : 0;
    const siteBonus = (hasRobotsTxt ? 3 : -4) + (hasSitemapXml ? 3 : -4);
    const totalScore = pages.length ? Math.max(0, Math.min(100, avgPageScore + siteBonus)) : 0;

    if (totalScore >= 85) {
      issues.push({
        severity: 'pass',
        code: 'OVERALL_HEALTHY',
        title: '站内基础 SEO 结构表现优秀',
        description: '核心页面的元数据、响应速度与移动端适配均达到良好水准。',
        url: rootUrl.href,
      });
    }

    const id = newId();
    const now = Date.now();
    this.db.run(
      `INSERT INTO seo_scans(id, site_id, target_url, score, pages_scanned, has_robots_txt, has_sitemap_xml, result_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      siteId,
      rootUrl.href,
      totalScore,
      pages.length,
      hasRobotsTxt ? 1 : 0,
      hasSitemapXml ? 1 : 0,
      JSON.stringify({ pages, issues }),
      now,
    );

    return {
      id,
      siteId,
      targetUrl: rootUrl.href,
      score: totalScore,
      pagesScanned: pages.length,
      hasRobotsTxt,
      hasSitemapXml,
      criticalCount: issues.filter((i) => i.severity === 'critical').length,
      warningCount: issues.filter((i) => i.severity === 'warning').length,
      passedCount: issues.filter((i) => i.severity === 'pass').length,
      pages,
      issues,
      createdAt: new Date(now).toISOString(),
    };
  }
}
