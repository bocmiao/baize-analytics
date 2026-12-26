import { describe, expect, it } from 'vitest';
import {
  decryptSecret,
  encryptSecret,
  hashPassword,
  ipMatchesRule,
  maskIpAddress,
  verifyPassword,
} from '../server/utils/crypto.js';
import {
  classifyTrafficSource,
  detectBot,
  normalizeDomain,
  normalizePath,
  parseUserAgent,
} from '../server/utils/parser.js';

describe('Crypto & Privacy Utilities', () => {
  it('hashes and verifies passwords with scrypt', async () => {
    const hash = await hashPassword('baize-secret-2026');
    expect(hash.startsWith('scrypt:')).toBe(true);
    expect(await verifyPassword('baize-secret-2026', hash)).toBe(true);
    expect(await verifyPassword('wrong-password', hash)).toBe(false);
  });

  it('encrypts and decrypts BYOK API secrets with AES-256-GCM', () => {
    const key = Buffer.alloc(32, 7);
    const sealed = encryptSecret('sk-deepseek-test-key-123456', key);
    expect(sealed).not.toContain('sk-deepseek');
    expect(decryptSecret(sealed, key)).toBe('sk-deepseek-test-key-123456');
  });

  it('masks IPv4/IPv6 addresses and evaluates CIDR exclusion rules', () => {
    expect(maskIpAddress('203.0.113.42')).toBe('203.0.113.0/24');
    expect(maskIpAddress('::ffff:198.51.100.7')).toBe('198.51.100.0/24');
    expect(ipMatchesRule('192.168.1.44', '192.168.1.0/24')).toBe(true);
    expect(ipMatchesRule('192.168.2.44', '192.168.1.0/24')).toBe(false);
    expect(ipMatchesRule('10.0.0.5', '10.0.0.5')).toBe(true);
  });
});

describe('Traffic Parser & Bot Detection', () => {
  it('classifies AI assistants, search engines, social, paid, and self-referrals while preserving exact subdomains', () => {
    expect(classifyTrafficSource('https://chatgpt.com/c/123', 'example.com')).toMatchObject({
      channel: 'ai',
      searchEngine: 'ChatGPT',
    });
    expect(classifyTrafficSource('https://l.meta.ai/', 'allagent.wiki')).toMatchObject({
      channel: 'ai',
      referrerHost: 'l.meta.ai',
      searchEngine: 'Meta AI',
    });
    expect(classifyTrafficSource('https://so.qq.com/s?q=agent', 'allagent.wiki')).toMatchObject({
      channel: 'search',
      referrerHost: 'so.qq.com',
      searchEngine: '微信/QQ搜索',
    });
    expect(classifyTrafficSource('https://www.bing.com/search?q=baize', 'allagent.wiki')).toMatchObject({
      channel: 'search',
      referrerHost: 'www.bing.com',
      searchEngine: 'Bing',
    });
    expect(classifyTrafficSource('https://cn.bing.com/search?q=baize', 'allagent.wiki')).toMatchObject({
      channel: 'search',
      referrerHost: 'cn.bing.com',
      searchEngine: 'Bing',
    });
    expect(classifyTrafficSource('https://www.google.com/search?q=baize', 'example.com')).toMatchObject({
      channel: 'search',
      referrerHost: 'www.google.com',
      searchEngine: 'Google',
    });
    expect(classifyTrafficSource('https://github.com/bocmiao/baize-analytics', 'example.com')).toMatchObject({
      channel: 'social',
      referrerHost: 'github.com',
    });
    expect(classifyTrafficSource('https://www.example.com/post', 'example.com')).toMatchObject({
      channel: 'direct',
      referrerHost: '',
    });
    expect(classifyTrafficSource('https://blog.example.com/post', 'example.com')).toMatchObject({
      channel: 'direct',
      referrerHost: '',
    });
    expect(classifyTrafficSource('', 'example.com', 'cpc', 'google')).toMatchObject({
      channel: 'paid',
    });
  });

  it('detects AI crawlers, search bots, headless stealth spiders, and normal browsers accurately', () => {
    expect(detectBot('Mozilla/5.0 AppleWebKit/537.36 (compatible; GPTBot/1.2)')).toMatchObject({
      isBot: true,
      category: 'ai',
    });
    expect(detectBot('Mozilla/5.0 (compatible; Googlebot/2.1)')).toMatchObject({
      isBot: true,
      category: 'search',
    });
    expect(
      detectBot('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36', {
        screen: '1280x1200',
        language: 'en-US',
      }),
    ).toMatchObject({ isBot: true, category: 'search' });
    expect(
      detectBot('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/150.0.0.0 Safari/537.36', {
        screen: '800x600',
        language: 'en-US',
      }),
    ).toMatchObject({ isBot: true, category: 'bot' });
    expect(
      detectBot('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36', {
        screen: '1920x1080',
        language: 'zh-CN',
        isp: '中国电信',
      }),
    ).toMatchObject({ isBot: false });
  });

  it('normalizes paths, domains, and user agents', () => {
    expect(normalizeDomain('https://Blog.Example.com/docs?x=1')).toBe('blog.example.com');
    expect(normalizePath('/docs/quickstart/?tab=1#top')).toBe('/docs/quickstart');
    expect(normalizePath('/')).toBe('/');
    const ua = parseUserAgent(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1',
    );
    expect(ua.device).toBe('mobile');
    expect(ua.os).toBe('iOS');
  });
});
