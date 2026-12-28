import React, { useState } from 'react';

/**
 * Zero-dependency vector brand icons, browser/OS badges, and SVG country flags.
 * Eliminates external favicon CDN leaks and Windows OS emoji flag ("CN"/"US") bugs.
 */

export function BaizeLogoMark({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-[7px] shrink-0 bg-[#18181b] text-white dark:bg-[#f4f4f5] dark:text-[#09090b] shadow-2xs ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.62)}
        height={Math.round(size * 0.62)}
        viewBox="0 0 16 16"
        fill="none"
      >
        <path
          d="M3 3.2L8 1.5L13 3.2V8.6C13 11.7 10.7 13.8 8 14.6C5.3 13.8 3 11.7 3 8.6V3.2Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M5.4 8.7L7.3 6.8L8.9 8.4L10.9 5.9"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

export function SiteFaviconBadge({
  domain,
  name,
  size = 22,
  className = '',
}: {
  domain?: string;
  name?: string;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const cleanHost = (domain || '')
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .split(':')[0]
    .trim();
  const isLocalOrDemo =
    !cleanHost ||
    cleanHost === 'localhost' ||
    cleanHost.endsWith('.local') ||
    cleanHost.endsWith('.dev') ||
    /^\d+\.\d+\.\d+\.\d+$/.test(cleanHost);
  const initial = ((name || cleanHost || 'B').replace(/^www\./i, '')[0] || 'B').toUpperCase();

  return (
    <span
      className={`inline-flex items-center justify-center rounded-[6px] shrink-0 border border-[var(--bz-border)] bg-[var(--bz-surface-muted)] text-[var(--bz-ink)] font-semibold overflow-hidden ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.48)) }}
    >
      {!isLocalOrDemo && !failed ? (
        <img
          src={`https://${cleanHost}/favicon.ico`}
          alt=""
          width={Math.round(size * 0.68)}
          height={Math.round(size * 0.68)}
          className="object-contain rounded-[2px]"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span>{initial}</span>
      )}
    </span>
  );
}

export function ReferrerIcon({
  host,
  channel,
  size = 15,
  className = '',
}: {
  host?: string | null;
  channel?: string | null;
  size?: number;
  className?: string;
}) {
  const h = (host || '').toLowerCase().trim();
  const ch = (channel || '').toLowerCase().trim();

  const wrap = (svg: React.ReactNode) => (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {svg}
    </span>
  );

  // 1. Direct traffic
  if (
    !h ||
    h === '(direct)' ||
    h === 'direct' ||
    h.includes('直接') ||
    h === '(none)'
  ) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect x="1" y="1" width="14" height="14" rx="3.5" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.2" />
        <path d="M5.5 10.5L10.5 5.5M10.5 5.5H6.5M10.5 5.5V9.5" stroke="currentColor" strokeOpacity="0.75" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>,
    );
  }

  // 2. Microsoft Bing
  if (h.includes('bing.') || h.includes('必应') || h === 'bing') {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#0284C7" fillOpacity="0.12" />
        <path d="M4.8 2.7L6.9 3.5V10.1L10.3 8.1L8.7 7.3L7.8 5.2L12.1 7.3V10.3L6.9 13.4L4.8 12.2V2.7Z" fill="#0284C7" />
      </svg>,
    );
  }

  // 3. Google
  if (h.includes('google.') || h.includes('谷歌') || h === 'google') {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <path d="M14.1 8.15c0-.46-.04-.9-.12-1.32H8v2.5h3.43a2.94 2.94 0 0 1-1.27 1.93v1.6h2.06c1.2-1.11 1.88-2.75 1.88-4.71Z" fill="#4285F4" />
        <path d="M8 14.4c1.72 0 3.16-.57 4.21-1.54l-2.06-1.6c-.57.38-1.3.61-2.15.61-1.65 0-3.05-1.12-3.55-2.62H2.33v1.65A6.39 6.39 0 0 0 8 14.4Z" fill="#34A853" />
        <path d="M4.45 9.25a3.84 3.84 0 0 1 0-2.5V5.1H2.33a6.4 6.4 0 0 0 0 5.8l2.12-1.65Z" fill="#FBBC05" />
        <path d="M8 4.13c.93 0 1.77.32 2.43.95l1.82-1.82A6.36 6.36 0 0 0 8 1.6a6.39 6.39 0 0 0-5.67 3.5l2.12 1.65C4.95 5.25 6.35 4.13 8 4.13Z" fill="#EA4335" />
      </svg>,
    );
  }

  // 4. Baidu
  if (h.includes('baidu.') || h.includes('百度') || h === 'baidu') {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#2932E1" fillOpacity="0.12" />
        <circle cx="5" cy="5.6" r="1.25" fill="#2932E1" />
        <circle cx="7.4" cy="4.2" r="1.2" fill="#2932E1" />
        <circle cx="10.1" cy="4.5" r="1.2" fill="#2932E1" />
        <circle cx="11.7" cy="6.6" r="1.15" fill="#2932E1" />
        <path d="M5.2 10.1C5.2 8.5 6.6 7.4 8.2 7.4C9.8 7.4 11.1 8.6 11.1 10.2C11.1 11.7 10 12.6 8.2 12.6C6.4 12.6 5.2 11.6 5.2 10.1Z" fill="#2932E1" />
      </svg>,
    );
  }

  // 5. Sogou
  if (h.includes('sogou.') || h.includes('搜狗') || h === 'sogou') {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#FB6622" />
        <path d="M10.6 5.4C10.1 4.9 9.2 4.6 8.1 4.6C6.4 4.6 5.4 5.4 5.4 6.5C5.4 7.6 6.3 8.1 7.9 8.4C9.2 8.7 9.6 9 9.6 9.6C9.6 10.3 8.9 10.7 7.9 10.7C6.9 10.7 6.1 10.4 5.5 9.8L4.7 10.9C5.5 11.6 6.6 12 7.9 12C9.8 12 11 11.1 11 9.6C11 8.3 10.1 7.8 8.4 7.4C7.1 7.1 6.8 6.9 6.8 6.3C6.8 5.8 7.3 5.5 8.2 5.5C9 5.5 9.6 5.8 10 6.2L10.6 5.4Z" fill="white" />
      </svg>,
    );
  }

  // 6. WeChat / QQ Search (so.qq.com / weixin)
  if (h.includes('weixin') || h.includes('wechat') || h.includes('微信')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#07C160" />
        <ellipse cx="6.7" cy="7.2" rx="3.6" ry="2.9" fill="white" />
        <ellipse cx="10.1" cy="9.4" rx="2.9" ry="2.3" fill="#DCFCE7" />
        <circle cx="5.5" cy="6.9" r="0.55" fill="#07C160" />
        <circle cx="7.8" cy="6.9" r="0.55" fill="#07C160" />
      </svg>,
    );
  }

  if (h.includes('qq.com') || h.includes('腾讯') || h.includes('qq搜索')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#0099FF" />
        <circle cx="7.5" cy="7.5" r="3.1" stroke="white" strokeWidth="1.6" />
        <path d="M9.9 9.9L12.1 12.1" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
      </svg>,
    );
  }

  // 7. 360 Search (so.com)
  if (h === 'so.com' || h.endsWith('.so.com') || h.includes('360')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#19B955" fillOpacity="0.14" />
        <circle cx="8" cy="8" r="4.4" stroke="#19B955" strokeWidth="1.8" />
        <path d="M8 5.2V10.8M5.2 8H10.8" stroke="#19B955" strokeWidth="1.5" strokeLinecap="round" />
      </svg>,
    );
  }

  // 8. AI Assistants & AI Search
  if (h.includes('chatgpt') || h.includes('openai')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#10A37F" />
        <circle cx="8" cy="8" r="3.8" stroke="white" strokeWidth="1.45" />
        <path d="M8 4.2L11.3 9.9H4.7L8 4.2Z" stroke="white" strokeWidth="1.15" strokeLinejoin="round" />
      </svg>,
    );
  }

  if (h.includes('claude') || h.includes('anthropic')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#D97757" />
        <path d="M8 3.3V12.7M3.3 8H12.7M4.7 4.7L11.3 11.3M11.3 4.7L4.7 11.3" stroke="white" strokeWidth="1.45" strokeLinecap="round" />
      </svg>,
    );
  }

  if (h.includes('perplexity')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#20808D" />
        <path d="M8 3.2V12.8M4.2 5.2L11.8 10.8M11.8 5.2L4.2 10.8" stroke="white" strokeWidth="1.4" strokeLinecap="round" />
      </svg>,
    );
  }

  if (h.includes('deepseek')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#4D6BFE" />
        <path d="M3.8 9.2C4.5 6.4 7.2 5 10.2 5.7C11.4 6 12.2 6.8 12.6 7.7C11.5 7.9 10.8 8.7 10.1 9.6C9 11 6.2 11.4 3.8 9.2Z" fill="white" />
      </svg>,
    );
  }

  if (h.includes('meta.ai') || h.includes('facebook.')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#0081FB" fillOpacity="0.12" />
        <path d="M3.3 9.4C3.3 7.3 4.6 5.7 5.9 5.7C7 5.7 7.8 6.6 8.7 8.1C9.5 9.4 10.1 10.2 10.9 10.2C11.8 10.2 12.6 9.3 12.6 8C12.6 6.7 11.8 5.7 10.8 5.7C10 5.7 9.3 6.3 8.5 7.5" stroke="#0081FB" strokeWidth="1.55" strokeLinecap="round" />
        <path d="M7.6 8.7C6.8 9.8 6.1 10.3 5.2 10.3C4.1 10.3 3.3 9.9 3.3 9.4" stroke="#0081FB" strokeWidth="1.55" strokeLinecap="round" />
      </svg>,
    );
  }

  if (h.includes('gemini') || h.includes('bard')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <path d="M8 1.8C8.3 5.3 10.7 7.7 14.2 8C10.7 8.3 8.3 10.7 8 14.2C7.7 10.7 5.3 8.3 1.8 8C5.3 7.7 7.7 5.3 8 1.8Z" fill="#6366F1" />
      </svg>,
    );
  }

  if (h.includes('kimi') || h.includes('moonshot') || h.includes('doubao') || h.includes('豆包') || h.includes('元宝') || h.includes('yuanbao') || h.includes('metaso') || ch === 'ai') {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#6366F1" fillOpacity="0.14" />
        <path d="M8 2.8L9.3 6.7L13.2 8L9.3 9.3L8 13.2L6.7 9.3L2.8 8L6.7 6.7L8 2.8Z" fill="#6366F1" />
      </svg>,
    );
  }

  // 9. X / Twitter / t.co / Grok
  if (h === 't.co' || h.endsWith('.t.co') || h.includes('twitter.') || h === 'x.com' || h.endsWith('.x.com') || h.includes('grok')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" className="fill-[#18181b] dark:fill-[#f4f4f5]" />
        <path d="M4.3 4.2H6.1L11.7 11.8H9.9L4.3 4.2ZM11.3 4.2L4.6 11.8" className="stroke-white dark:stroke-[#09090b]" strokeWidth="1.35" strokeLinecap="round" />
      </svg>,
    );
  }

  // 10. GitHub
  if (h.includes('github.')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor">
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M8 1.4a6.6 6.6 0 0 0-2.09 12.86c.33.06.45-.14.45-.32v-1.12c-1.84.4-2.23-.88-2.23-.88-.3-.76-.73-.97-.73-.97-.6-.41.05-.4.05-.4.66.05 1.01.68 1.01.68.59 1.01 1.54.72 1.92.55.06-.43.23-.72.42-.88-1.47-.17-3.01-.73-3.01-3.26 0-.72.26-1.31.68-1.77-.07-.17-.3-.84.06-1.75 0 0 .56-.18 1.82.68a6.3 6.3 0 0 1 3.3 0c1.26-.86 1.82-.68 1.82-.68.36.91.13 1.58.06 1.75.42.46.68 1.05.68 1.77 0 2.54-1.54 3.09-3.02 3.25.24.21.45.61.45 1.23v1.83c0 .18.12.39.45.32A6.6 6.6 0 0 0 8 1.4Z"
        />
      </svg>,
    );
  }

  // 11. Zhihu / Bilibili / Xiaohongshu / V2EX / Juejin / Hacker News / Reddit
  if (h.includes('zhihu.') || h.includes('知乎')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#056DE8" />
        <text x="8" y="11.3" textAnchor="middle" fill="white" fontSize="9.2" fontWeight="700">知</text>
      </svg>,
    );
  }

  if (h.includes('bilibili.') || h.includes('b23.tv')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect x="2" y="4.2" width="12" height="8.8" rx="2.4" stroke="#FB7299" strokeWidth="1.5" />
        <path d="M5.5 2.4L7.1 4.1M10.5 2.4L8.9 4.1" stroke="#FB7299" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="5.9" cy="8.4" r="0.9" fill="#FB7299" />
        <circle cx="10.1" cy="8.4" r="0.9" fill="#FB7299" />
      </svg>,
    );
  }

  if (h.includes('xiaohongshu') || h.includes('xhslink')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#FF2442" />
        <text x="8" y="11.1" textAnchor="middle" fill="white" fontSize="7.8" fontWeight="800">RED</text>
      </svg>,
    );
  }

  if (h.includes('v2ex.')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#27272A" />
        <text x="8" y="11" textAnchor="middle" fill="white" fontSize="8" fontWeight="700">V2</text>
      </svg>,
    );
  }

  if (h.includes('juejin.')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.8" fill="#1E80FF" fillOpacity="0.12" />
        <path d="M8 3.6L11.6 6.5L8 9.4L4.4 6.5L8 3.6ZM4.2 9.4L8 12.4L11.8 9.4" stroke="#1E80FF" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round" />
      </svg>,
    );
  }

  if (h.includes('ycombinator.') || h === 'news.ycombinator.com') {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect width="16" height="16" rx="3.5" fill="#FF6600" />
        <path d="M5.2 4.3L8 8.6L10.8 4.3M8 8.6V12" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>,
    );
  }

  if (h.includes('reddit.')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <circle cx="8" cy="8" r="6.8" fill="#FF4500" />
        <circle cx="6.1" cy="8.2" r="0.95" fill="white" />
        <circle cx="9.9" cy="8.2" r="0.95" fill="white" />
        <path d="M5.8 10.6C6.5 11.2 9.5 11.2 10.2 10.6" stroke="white" strokeWidth="1.2" strokeLinecap="round" />
      </svg>,
    );
  }

  // 12. Channel-level icons (when host is a channel key)
  if (h === 'search' || ch === 'search') {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <circle cx="7.2" cy="7.2" r="4.3" stroke="currentColor" strokeOpacity="0.7" strokeWidth="1.45" />
        <path d="M10.5 10.5L13.3 13.3" stroke="currentColor" strokeOpacity="0.7" strokeWidth="1.45" strokeLinecap="round" />
      </svg>,
    );
  }

  if (h === 'social' || ch === 'social') {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <circle cx="11.5" cy="3.8" r="1.9" stroke="currentColor" strokeOpacity="0.7" strokeWidth="1.35" />
        <circle cx="4.3" cy="8" r="1.9" stroke="currentColor" strokeOpacity="0.7" strokeWidth="1.35" />
        <circle cx="11.5" cy="12.2" r="1.9" stroke="currentColor" strokeOpacity="0.7" strokeWidth="1.35" />
        <path d="M6 7L9.8 4.8M6 9L9.8 11.2" stroke="currentColor" strokeOpacity="0.7" strokeWidth="1.3" />
      </svg>,
    );
  }

  // 13. Fallback clean monogram domain badge
  const cleanLetter = (h.replace(/^(www\.|m\.|cn\.|l\.)/i, '')[0] || '🌐').toUpperCase();
  return wrap(
    <span
      className="inline-flex items-center justify-center rounded-[4px] border border-[var(--bz-border)] bg-[var(--bz-surface-muted)] text-[var(--bz-ink-2)] font-semibold leading-none"
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.6)) }}
    >
      {cleanLetter}
    </span>,
  );
}

export function BrowserIcon({
  name,
  size = 15,
  className = '',
}: {
  name?: string | null;
  size?: number;
  className?: string;
}) {
  const b = (name || '').toLowerCase();
  const wrap = (svg: React.ReactNode) => (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {svg}
    </span>
  );

  if (b.includes('chrome') || b.includes('chromium')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <circle cx="8" cy="8" r="6.5" fill="#FBBC05" />
        <path d="M8 1.5A6.5 6.5 0 0 1 13.6 4.75H8A3.25 3.25 0 0 0 5.18 6.38L2.38 1.55A6.47 6.47 0 0 1 8 1.5Z" fill="#EA4335" />
        <path d="M2.38 4.75L5.2 9.62A3.25 3.25 0 0 0 8 11.25L5.2 14.38A6.5 6.5 0 0 1 2.38 4.75Z" fill="#34A853" />
        <circle cx="8" cy="8" r="2.8" fill="white" />
        <circle cx="8" cy="8" r="2.15" fill="#4285F4" />
      </svg>,
    );
  }

  if (b.includes('safari')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <circle cx="8" cy="8" r="6.5" fill="#0EA5E9" />
        <polygon points="8,8 11.4,4.6 9.3,9.3" fill="#EF4444" />
        <polygon points="8,8 4.6,11.4 6.7,6.7" fill="white" />
      </svg>,
    );
  }

  if (b.includes('edge')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <circle cx="8" cy="8" r="6.5" fill="#0284C7" />
        <path d="M4.2 9.8C4.2 6.8 6.5 4.6 9.3 4.6C11.1 4.6 12.4 5.7 12.4 7.1C12.4 8.4 11.4 9.2 10.1 9.2C9.1 9.2 8.4 8.6 8.4 7.8C7.1 8.1 6.6 9.3 7.3 10.5C8 11.6 9.8 11.9 11.4 11.2" stroke="#38BDF8" strokeWidth="1.7" strokeLinecap="round" />
      </svg>,
    );
  }

  if (b.includes('firefox')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <circle cx="8" cy="8" r="6.5" fill="#F97316" />
        <circle cx="8.3" cy="8.3" r="3.4" fill="#7C3AED" />
        <path d="M9.8 4.2C11.8 5 12.8 7.2 12 9.6C11.3 11.6 9.1 12.7 6.9 12" stroke="#FACC15" strokeWidth="1.6" strokeLinecap="round" />
      </svg>,
    );
  }

  if (b.includes('wechat') || b.includes('micromessenger') || b.includes('微信')) {
    return <ReferrerIcon host="weixin.qq.com" size={size} className={className} />;
  }

  return wrap(
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <circle cx="8" cy="8" r="6.2" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.3" />
      <ellipse cx="8" cy="8" rx="2.8" ry="6.2" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.2" />
      <path d="M2 8H14" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.2" />
    </svg>,
  );
}

export function OsIcon({
  name,
  size = 15,
  className = '',
}: {
  name?: string | null;
  size?: number;
  className?: string;
}) {
  const os = (name || '').toLowerCase();
  const wrap = (svg: React.ReactNode) => (
    <span
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {svg}
    </span>
  );

  if (os.includes('win')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="#0078D4">
        <rect x="2" y="2" width="5.5" height="5.5" rx="0.8" />
        <rect x="8.5" y="2" width="5.5" height="5.5" rx="0.8" />
        <rect x="2" y="8.5" width="5.5" height="5.5" rx="0.8" />
        <rect x="8.5" y="8.5" width="5.5" height="5.5" rx="0.8" />
      </svg>,
    );
  }

  if (os.includes('mac') || os.includes('ios') || os.includes('ipad') || os.includes('apple')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor">
        <path d="M11.1 8.5c0-1.5 1.2-2.2 1.3-2.3-.7-1-1.8-1.2-2.2-1.2-.9-.1-1.8.5-2.3.5-.5 0-1.2-.5-2-.5-1 0-2 .6-2.5 1.5-1.1 1.9-.3 4.7.8 6.2.5.7 1.1 1.6 2 1.5.8 0 1.1-.5 2-.5.9 0 1.2.5 2 .5.9 0 1.4-.7 1.9-1.5.6-.9.9-1.7.9-1.8-.1 0-1.9-.7-1.9-2.4ZM9.6 3.9c.4-.5.7-1.2.6-1.9-.6 0-1.4.4-1.8.9-.4.4-.7 1.2-.6 1.8.7.1 1.4-.3 1.8-.8Z" />
      </svg>,
    );
  }

  if (os.includes('android') || os.includes('harmony')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <path d="M3.2 11.2C3.2 8.3 5.3 6.2 8 6.2C10.7 6.2 12.8 8.3 12.8 11.2H3.2Z" fill="#22C55E" />
        <path d="M5.1 4.3L6.2 6.3M10.9 4.3L9.8 6.3" stroke="#22C55E" strokeWidth="1.3" strokeLinecap="round" />
        <circle cx="6.2" cy="9" r="0.65" fill="white" />
        <circle cx="9.8" cy="9" r="0.65" fill="white" />
      </svg>,
    );
  }

  if (os.includes('linux') || os.includes('ubuntu') || os.includes('debian')) {
    return wrap(
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <rect x="2" y="2.5" width="12" height="11" rx="2.5" stroke="currentColor" strokeOpacity="0.65" strokeWidth="1.3" />
        <path d="M4.8 6.4L7 8.2L4.8 10M8.2 10H11" stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
      </svg>,
    );
  }

  return wrap(
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <rect x="2.2" y="3" width="11.6" height="8" rx="1.6" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.3" />
      <path d="M5.5 13H10.5" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.3" strokeLinecap="round" />
    </svg>,
  );
}

export function DeviceIcon({
  type,
  size = 15,
  className = '',
}: {
  type?: string | null;
  size?: number;
  className?: string;
}) {
  const t = (type || '').toLowerCase();
  if (t === 'mobile' || t.includes('移动') || t.includes('手机')) {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`}>
        <rect x="4.3" y="1.8" width="7.4" height="12.4" rx="1.7" stroke="currentColor" strokeWidth="1.35" />
        <circle cx="8" cy="12" r="0.65" fill="currentColor" />
      </svg>
    );
  }
  if (t === 'tablet' || t.includes('平板')) {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`}>
        <rect x="3" y="2" width="10" height="12" rx="1.7" stroke="currentColor" strokeWidth="1.35" />
        <circle cx="8" cy="11.8" r="0.65" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" className={`shrink-0 ${className}`}>
      <rect x="1.8" y="2.5" width="12.4" height="8.4" rx="1.6" stroke="currentColor" strokeWidth="1.35" />
      <path d="M5.3 13.4H10.7M8 10.9V13.4" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
    </svg>
  );
}

export function CountryFlag({
  code,
  size = 16,
  className = '',
}: {
  code?: string | null;
  size?: number;
  className?: string;
}) {
  const raw = (code || '').trim().toUpperCase();
  const c =
    raw === 'CHINA' || raw === '中国'
      ? 'CN'
      : raw === 'UNITED STATES' || raw === 'USA' || raw === '美国'
        ? 'US'
        : raw === 'HONG KONG' || raw === '中国香港' || raw === '香港'
          ? 'HK'
          : raw === 'TAIWAN' || raw === '中国台湾' || raw === '台湾'
            ? 'TW'
            : raw === 'SINGAPORE' || raw === '新加坡'
              ? 'SG'
              : raw === 'JAPAN' || raw === '日本'
                ? 'JP'
                : raw === 'SOUTH KOREA' || raw === 'KOREA' || raw === '韩国'
                  ? 'KR'
                  : raw === 'UNITED KINGDOM' || raw === 'UK' || raw === '英国'
                    ? 'GB'
                    : raw === 'GERMANY' || raw === '德国'
                      ? 'DE'
                      : raw === 'FRANCE' || raw === '法国'
                        ? 'FR'
                        : raw === 'CANADA' || raw === '加拿大'
                          ? 'CA'
                          : raw === 'AUSTRALIA' || raw === '澳大利亚'
                            ? 'AU'
                            : raw;

  const h = Math.round(size * 0.75);
  const frame = (inner: React.ReactNode) => (
    <svg
      width={size}
      height={h}
      viewBox="0 0 20 15"
      className={`inline-block shrink-0 rounded-[2.5px] overflow-hidden shadow-[0_0_0_0.6px_rgba(0,0,0,0.14)] dark:shadow-[0_0_0_0.6px_rgba(255,255,255,0.2)] ${className}`}
      aria-hidden="true"
    >
      {inner}
    </svg>
  );

  switch (c) {
    case 'CN':
    case 'MO':
      return frame(
        <>
          <rect width="20" height="15" fill="#DE2910" />
          <circle cx="4.5" cy="4.4" r="1.7" fill="#FFDE00" />
          <circle cx="7.9" cy="2.1" r="0.55" fill="#FFDE00" />
          <circle cx="9.2" cy="3.6" r="0.55" fill="#FFDE00" />
          <circle cx="9.1" cy="5.6" r="0.55" fill="#FFDE00" />
          <circle cx="7.7" cy="7.0" r="0.55" fill="#FFDE00" />
        </>,
      );
    case 'HK':
      return frame(
        <>
          <rect width="20" height="15" fill="#DE2910" />
          <circle cx="10" cy="7.5" r="3.2" fill="none" stroke="white" strokeWidth="1.3" strokeDasharray="2 1.2" />
          <circle cx="10" cy="7.5" r="1.1" fill="white" />
        </>,
      );
    case 'TW':
      return frame(
        <>
          <rect width="20" height="15" fill="#FE0000" />
          <rect width="10" height="7.5" fill="#000095" />
          <circle cx="5" cy="3.75" r="1.8" fill="white" />
        </>,
      );
    case 'US':
      return frame(
        <>
          <rect width="20" height="15" fill="#B22234" />
          <path d="M0 2.3H20M0 5.4H20M0 8.5H20M0 11.6H20" stroke="white" strokeWidth="1.35" />
          <rect width="9" height="8" fill="#3C3B6E" />
          <circle cx="2.5" cy="2.5" r="0.6" fill="white" />
          <circle cx="5.8" cy="2.5" r="0.6" fill="white" />
          <circle cx="4.1" cy="4.2" r="0.6" fill="white" />
          <circle cx="2.5" cy="5.9" r="0.6" fill="white" />
          <circle cx="5.8" cy="5.9" r="0.6" fill="white" />
        </>,
      );
    case 'SG':
      return frame(
        <>
          <rect width="20" height="7.5" fill="#EF3340" />
          <rect y="7.5" width="20" height="7.5" fill="white" />
          <circle cx="4.6" cy="3.8" r="2.1" fill="white" />
          <circle cx="5.4" cy="3.8" r="1.8" fill="#EF3340" />
        </>,
      );
    case 'JP':
      return frame(
        <>
          <rect width="20" height="15" fill="white" />
          <circle cx="10" cy="7.5" r="3.8" fill="#BC002D" />
        </>,
      );
    case 'KR':
      return frame(
        <>
          <rect width="20" height="15" fill="white" />
          <circle cx="10" cy="7.5" r="3.3" fill="#CD2E3A" />
          <path d="M6.7 7.5A3.3 3.3 0 0 0 13.3 7.5Z" fill="#0047A0" />
        </>,
      );
    case 'GB':
      return frame(
        <>
          <rect width="20" height="15" fill="#012169" />
          <path d="M0 0L20 15M20 0L0 15" stroke="white" strokeWidth="2.4" />
          <path d="M0 0L20 15M20 0L0 15" stroke="#C8102E" strokeWidth="1.1" />
          <path d="M10 0V15M0 7.5H20" stroke="white" strokeWidth="3.8" />
          <path d="M10 0V15M0 7.5H20" stroke="#C8102E" strokeWidth="2.1" />
        </>,
      );
    case 'DE':
      return frame(
        <>
          <rect width="20" height="5" fill="#000000" />
          <rect y="5" width="20" height="5" fill="#DD0000" />
          <rect y="10" width="20" height="5" fill="#FFCE00" />
        </>,
      );
    case 'FR':
      return frame(
        <>
          <rect width="6.7" height="15" fill="#002395" />
          <rect x="6.7" width="6.6" height="15" fill="white" />
          <rect x="13.3" width="6.7" height="15" fill="#ED2939" />
        </>,
      );
    case 'CA':
      return frame(
        <>
          <rect width="5" height="15" fill="#FF0000" />
          <rect x="5" width="10" height="15" fill="white" />
          <rect x="15" width="5" height="15" fill="#FF0000" />
          <polygon points="10,3.8 12.2,8.8 7.8,8.8" fill="#FF0000" />
        </>,
      );
    case 'AU':
      return frame(
        <>
          <rect width="20" height="15" fill="#00008B" />
          <path d="M0 0L9 6.8M9 0L0 6.8" stroke="white" strokeWidth="1.4" />
          <path d="M4.5 0V6.8M0 3.4H9" stroke="#FF0000" strokeWidth="1.3" />
          <circle cx="4.5" cy="11.2" r="1.1" fill="white" />
          <circle cx="14.5" cy="5.5" r="0.8" fill="white" />
          <circle cx="15.5" cy="10.8" r="0.9" fill="white" />
        </>,
      );
    case 'NL':
      return frame(
        <>
          <rect width="20" height="5" fill="#AE1C28" />
          <rect y="5" width="20" height="5" fill="white" />
          <rect y="10" width="20" height="5" fill="#21468B" />
        </>,
      );
    case 'RU':
      return frame(
        <>
          <rect width="20" height="5" fill="white" />
          <rect y="5" width="20" height="5" fill="#0039A6" />
          <rect y="10" width="20" height="5" fill="#D52B1E" />
        </>,
      );
    case 'IN':
      return frame(
        <>
          <rect width="20" height="5" fill="#FF9933" />
          <rect y="5" width="20" height="5" fill="white" />
          <rect y="10" width="20" height="5" fill="#138808" />
          <circle cx="10" cy="7.5" r="1.5" stroke="#000080" strokeWidth="0.9" fill="none" />
        </>,
      );
    default:
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="none"
          className={`inline-block shrink-0 text-[var(--bz-ink-3)] ${className}`}
          aria-hidden="true"
        >
          <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.2" />
          <ellipse cx="8" cy="8" rx="2.7" ry="6" stroke="currentColor" strokeWidth="1.1" />
          <path d="M2.2 8H13.8" stroke="currentColor" strokeWidth="1.1" />
        </svg>
      );
  }
}
