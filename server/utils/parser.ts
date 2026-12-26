import { UAParser } from 'ua-parser-js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { lookupOfflineGeoIp } from './geoip.js';

interface BotRule {
  id: string;
  name: string;
  category: 'ai' | 'search' | 'bot';
  tokens: string[];
}

const currentDir = dirname(fileURLToPath(import.meta.url));
const botRulesPath = resolve(currentDir, '../data/bot-rules.json');
const botRulesData = JSON.parse(readFileSync(botRulesPath, 'utf8')) as { rules: BotRule[] };

const SEARCH_ENGINES: Array<{ match: RegExp; name: string }> = [
  { match: /(^|\.)google\./i, name: 'Google' },
  { match: /(^|\.)bing\.com$/i, name: 'Bing' },
  { match: /(^|\.)baidu\.com$/i, name: '百度' },
  { match: /(^|\.)sogou\.com$/i, name: '搜狗' },
  { match: /(^|\.)so\.com$/i, name: '360搜索' },
  { match: /(^|\.)so\.qq\.com$/i, name: '微信/QQ搜索' },
  { match: /(^|\.)sm\.cn$/i, name: '神马搜索' },
  { match: /(^|\.)toutiao\.com$/i, name: '头条搜索' },
  { match: /(^|\.)duckduckgo\.com$/i, name: 'DuckDuckGo' },
  { match: /(^|\.)yandex\./i, name: 'Yandex' },
  { match: /(^|\.)yahoo\./i, name: 'Yahoo' },
  { match: /(^|\.)quark\.cn$/i, name: '夸克搜索' },
];

const AI_ASSISTANTS: Array<{ match: RegExp; name: string }> = [
  { match: /(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$/i, name: 'ChatGPT' },
  { match: /(^|\.)perplexity\.ai$/i, name: 'Perplexity' },
  { match: /(^|\.)claude\.ai$/i, name: 'Claude' },
  { match: /(^|\.)gemini\.google\.com$/i, name: 'Gemini' },
  { match: /(^|\.)meta\.ai$/i, name: 'Meta AI' },
  { match: /(^|\.)grok\.com$/i, name: 'Grok' },
  { match: /(^|\.)kimi\.moonshot\.cn$|(^|\.)kimi\.ai$/i, name: 'Kimi' },
  { match: /(^|\.)chat\.deepseek\.com$|(^|\.)deepseek\.com$/i, name: 'DeepSeek' },
  { match: /(^|\.)doubao\.com$/i, name: '豆包' },
  { match: /(^|\.)yuanbao\.tencent\.com$|(^|\.)ima\.qq\.com$/i, name: '腾讯元宝' },
  { match: /(^|\.)yiyan\.baidu\.com$|(^|\.)wenxin\.baidu\.com$/i, name: '文心一言' },
  { match: /(^|\.)tongyi\.aliyun\.com$|(^|\.)qianwen\.com$/i, name: '通义千问' },
  { match: /(^|\.)metaso\.cn$/i, name: '秘塔搜索' },
  { match: /(^|\.)copilot\.microsoft\.com$/i, name: 'Copilot' },
  { match: /(^|\.)poe\.com$/i, name: 'Poe' },
];

const SOCIAL_NETWORKS: Array<{ match: RegExp; name: string }> = [
  { match: /(^|\.)github\.com$/i, name: 'GitHub' },
  { match: /(^|\.)x\.com$|(^|\.)twitter\.com$|(^|\.)t\.co$/i, name: 'X / Twitter' },
  { match: /(^|\.)zhihu\.com$/i, name: '知乎' },
  { match: /(^|\.)bilibili\.com$/i, name: '哔哩哔哩' },
  { match: /(^|\.)xiaohongshu\.com$/i, name: '小红书' },
  { match: /(^|\.)weibo\.com$/i, name: '微博' },
  { match: /(^|\.)weixin\.qq\.com$|(^|\.)mp\.weixin\.qq\.com$/i, name: '微信' },
  { match: /(^|\.)v2ex\.com$/i, name: 'V2EX' },
  { match: /(^|\.)juejin\.cn$/i, name: '掘金' },
  { match: /(^|\.)reddit\.com$/i, name: 'Reddit' },
  { match: /(^|\.)news\.ycombinator\.com$/i, name: 'Hacker News' },
  { match: /(^|\.)youtube\.com$|(^|\.)youtu\.be$/i, name: 'YouTube' },
  { match: /(^|\.)linkedin\.com$/i, name: 'LinkedIn' },
];

export interface ParsedUA {
  browser: string;
  browserVersion: string;
  os: string;
  osVersion: string;
  device: 'desktop' | 'mobile' | 'tablet' | 'other';
}

export function parseUserAgent(ua: string): ParsedUA {
  if (!ua) {
    return { browser: 'Unknown', browserVersion: '', os: 'Unknown', osVersion: '', device: 'other' };
  }
  const parser = new UAParser(ua);
  const browser = parser.getBrowser();
  const os = parser.getOS();
  const device = parser.getDevice();

  let deviceType: 'desktop' | 'mobile' | 'tablet' | 'other' = 'desktop';
  if (device.type === 'mobile') deviceType = 'mobile';
  else if (device.type === 'tablet') deviceType = 'tablet';
  else if (device.type && ['smarttv', 'wearable', 'console', 'embedded'].includes(device.type)) deviceType = 'other';
  else if (/mobile|android|iphone/i.test(ua) && !/ipad|tablet/i.test(ua)) deviceType = 'mobile';
  else if (/ipad|tablet/i.test(ua)) deviceType = 'tablet';
  else if (!browser.name && !os.name) deviceType = 'other';

  return {
    browser: browser.name || 'Unknown',
    browserVersion: browser.major || browser.version?.split('.')[0] || '',
    os: os.name || 'Unknown',
    osVersion: os.version?.split('.')[0] || '',
    device: deviceType,
  };
}

export interface BotCheckResult {
  isBot: boolean;
  botName: string;
  category: 'ai' | 'search' | 'bot' | null;
}

export interface BotEnvHints {
  screen?: string;
  language?: string;
  isp?: string;
  os?: string;
  browser?: string;
  botSignal?: string;
}

const DATACENTER_ISP_RE =
  /Cloudflare|Tencent Building|Tencent Cloud|Alibaba|Aliyun|Amazon|AWS|Microsoft Corporation|Google Cloud|DigitalOcean|Linode|Akamai|Vultr|Choopa|Hetzner|OVH|Fastly|Datacamp|Cogent|Scaleway|Contabo/i;

export function detectBot(ua: string, hints?: BotEnvHints): BotCheckResult {
  if (!ua) return { isBot: false, botName: '', category: null };
  const lower = ua.toLowerCase();
  for (const rule of botRulesData.rules) {
    if (rule.tokens.some((token) => lower.includes(token))) {
      return { isBot: true, botName: rule.name, category: rule.category };
    }
  }

  if (hints) {
    if (hints.botSignal) {
      return { isBot: true, botName: 'Headless Browser', category: 'bot' };
    }
    const screen = (hints.screen || '').trim();
    const lang = (hints.language || '').trim();
    const isp = (hints.isp || '').trim();

    // Chromium default unconfigured headless screen size
    if (screen === '800x600' || screen === '0x0') {
      return { isBot: true, botName: 'Headless Chromium', category: 'bot' };
    }
    // Stealth headless render spider pool (1280x1200 synthetic viewport + en-US)
    if (screen === '1280x1200' && /^en(-US)?$/i.test(lang)) {
      return { isBot: true, botName: 'Stealth Render Spider', category: 'search' };
    }
    // Cloud/IDC headless Linux Chrome scrapers
    if (hints.os === 'Linux' && hints.browser === 'Chrome' && DATACENTER_ISP_RE.test(isp)) {
      return { isBot: true, botName: 'Cloud Headless Scraper', category: 'bot' };
    }
    if (/Tencent Building|Fastly,\s*Inc|Datacamp Limited/i.test(isp) && /^en(-US)?$/i.test(lang)) {
      return { isBot: true, botName: 'Cloud Render Bot', category: 'bot' };
    }
  }

  return { isBot: false, botName: '', category: null };
}

export interface ChannelResult {
  channel: 'direct' | 'search' | 'ai' | 'social' | 'paid' | 'referral';
  referrerHost: string;
  searchEngine: string | null;
}

export function classifyTrafficSource(
  referrer: string,
  siteDomain: string,
  utmMedium?: string | null,
  utmSource?: string | null,
  customAiHosts: string[] = [],
): ChannelResult {
  const medium = (utmMedium ?? '').toLowerCase();
  const source = (utmSource ?? '').toLowerCase();

  let referrerHost = '';
  if (referrer) {
    try {
      const parsed = new URL(referrer);
      referrerHost = parsed.hostname.toLowerCase();
    } catch {
      referrerHost = '';
    }
  }

  const normalizedSite = siteDomain.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
  const bareRef = referrerHost.replace(/^www\./, '');
  if (referrerHost && (bareRef === normalizedSite || bareRef.endsWith(`.${normalizedSite}`))) {
    referrerHost = '';
  }

  if (/(cpc|ppc|paid|ads|display|sem)/i.test(medium)) {
    return { channel: 'paid', referrerHost: referrerHost || source || 'paid', searchEngine: null };
  }

  if (referrerHost) {
    for (const ai of AI_ASSISTANTS) {
      if (ai.match.test(referrerHost)) {
        return { channel: 'ai', referrerHost, searchEngine: ai.name };
      }
    }
    if (customAiHosts.some((h) => referrerHost === h.toLowerCase() || referrerHost.endsWith(`.${h.toLowerCase()}`))) {
      return { channel: 'ai', referrerHost, searchEngine: referrerHost };
    }
    for (const se of SEARCH_ENGINES) {
      if (se.match.test(referrerHost)) {
        return { channel: 'search', referrerHost, searchEngine: se.name };
      }
    }
    for (const social of SOCIAL_NETWORKS) {
      if (social.match.test(referrerHost)) {
        return { channel: 'social', referrerHost, searchEngine: null };
      }
    }
    return { channel: 'referral', referrerHost, searchEngine: null };
  }

  if (source) {
    if (/(google|bing|baidu|sogou|duckduckgo)/i.test(source)) {
      return { channel: 'search', referrerHost: source, searchEngine: source };
    }
    if (/(chatgpt|perplexity|claude|deepseek|kimi|gemini)/i.test(source)) {
      return { channel: 'ai', referrerHost: source, searchEngine: source };
    }
    if (/(wechat|weixin|zhihu|bilibili|xiaohongshu|weibo|twitter|x|github|v2ex|juejin)/i.test(source)) {
      return { channel: 'social', referrerHost: source, searchEngine: null };
    }
    return { channel: 'referral', referrerHost: source, searchEngine: null };
  }

  return { channel: 'direct', referrerHost: '', searchEngine: null };
}

export function extractGeoFromHeaders(
  headers: Record<string, string | string[] | undefined>,
  clientIp?: string,
): {
  country: string;
  region: string;
  city: string;
  isp: string;
} {
  const header = (name: string) => {
    const val = headers[name.toLowerCase()];
    return Array.isArray(val) ? val[0] ?? '' : val ?? '';
  };

  let country = (
    header('eo-client-geo-country') ||
    header('cf-ipcountry') ||
    header('x-vercel-ip-country') ||
    header('x-geo-country') ||
    header('x-country-code') ||
    ''
  )
    .trim()
    .toUpperCase();
  if (country === 'XX' || country === 'T1') country = '';

  let region = decodeSafe(
    header('eo-client-geo-region') ||
      header('x-vercel-ip-country-region') ||
      header('cf-region') ||
      header('x-geo-region') ||
      '',
  );

  let city = decodeSafe(
    header('eo-client-geo-city') ||
      header('x-vercel-ip-city') ||
      header('cf-ipcity') ||
      header('x-geo-city') ||
      '',
  );

  let isp = decodeSafe(header('eo-client-geo-isp') || header('x-geo-isp') || '');

  // Fallback to fast offline ip2region XDB when CDN headers omit province/city/country
  if (clientIp && (!country || !region)) {
    const offline = lookupOfflineGeoIp(clientIp);
    if (offline) {
      if (!country && offline.country !== 'Unknown') country = offline.country;
      if (!region && offline.region !== 'Unknown') region = offline.region;
      if (!city && offline.city !== 'Unknown') city = offline.city;
      if (!isp && offline.isp !== 'Unknown') isp = offline.isp;
    }
  }

  return {
    country: country || 'Unknown',
    region: region || 'Unknown',
    city: city || 'Unknown',
    isp: isp || 'Unknown',
  };
}

function decodeSafe(input: string): string {
  if (!input) return '';
  try {
    return decodeURIComponent(input).trim();
  } catch {
    return input.trim();
  }
}

export function normalizePath(rawPath: string): string {
  if (!rawPath) return '/';
  let p = rawPath.split('?')[0].split('#')[0].trim();
  if (!p.startsWith('/')) p = `/${p}`;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p.slice(0, 1024);
}

export function normalizeDomain(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .replace(/:\d+$/, '');
}

export function formatCivilDate(ts: number, timezone = 'Asia/Shanghai'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(ts));
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return `${map.year}-${map.month}-${map.day}`;
  } catch {
    return new Date(ts).toISOString().slice(0, 10);
  }
}

export function formatBucketKey(
  ts: number,
  granularity: 'hour' | 'day' | 'week' | 'month',
  timezone = 'Asia/Shanghai',
): { bucket: string; label: string } {
  const date = new Date(ts);
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date);
    const m = Object.fromEntries(parts.map((p) => [p.type, p.value]));

    if (granularity === 'hour') {
      return {
        bucket: `${m.year}-${m.month}-${m.day} ${m.hour}:00`,
        label: `${m.month}-${m.day} ${m.hour}:00`,
      };
    }
    if (granularity === 'month') {
      return {
        bucket: `${m.year}-${m.month}`,
        label: `${m.year}-${m.month}`,
      };
    }
    if (granularity === 'week') {
      const d = new Date(`${m.year}-${m.month}-${m.day}T12:00:00Z`);
      const dayOfWeek = (d.getUTCDay() + 6) % 7; // Monday = 0
      d.setUTCDate(d.getUTCDate() - dayOfWeek);
      const iso = d.toISOString().slice(0, 10);
      return { bucket: iso, label: `${iso.slice(5)} 周` };
    }
    return {
      bucket: `${m.year}-${m.month}-${m.day}`,
      label: `${m.month}-${m.day}`,
    };
  } catch {
    const iso = date.toISOString();
    return { bucket: iso.slice(0, 10), label: iso.slice(5, 10) };
  }
}
