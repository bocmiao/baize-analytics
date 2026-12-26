import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  Code2,
  Globe,
  Moon,
  SearchCheck,
  ShieldCheck,
  Sparkles,
  Sun,
  Zap,
} from 'lucide-react';
import { useApp } from '@/context/AppContext';

export function LandingPage() {
  const { theme, toggleTheme, lang, setLang, setupRequired, user } = useApp();
  const en = lang === 'en';
  const [heroMetric, setHeroMetric] = useState<'pv' | 'uv' | 'seo'>('pv');

  const heroCurves = {
    pv: {
      title: en ? 'Traffic Trend · Daily Pageviews' : '访问趋势 · 每日浏览量',
      badge: en ? 'AI referrals +42%' : 'AI 推荐流量 +42%',
      path: 'M0 92 C 38 86, 62 66, 98 70 C 134 74, 160 44, 196 48 C 232 52, 265 28, 305 32 C 345 36, 378 12, 420 16',
      insight: en
        ? 'Baize AI: /docs/quickstart drove 41% of snippet copy conversions'
        : '白泽 AI：文档页 /docs/quickstart 贡献了 41% 的代码复制转化',
    },
    uv: {
      title: en ? 'Unique Visitors · 30-Day Growth' : '独立访客 · 30 天持续增长',
      badge: en ? 'Returning readers 34%' : '回访老客占比 34%',
      path: 'M0 84 C 42 80, 74 72, 108 62 C 142 52, 172 58, 208 42 C 244 26, 282 34, 326 22 C 370 14, 392 18, 420 10',
      insight: en
        ? 'Baize AI: Cookieless & standard modes filter 100% of AI scraper noise'
        : '白泽 AI：已自动剥离 GPTBot / ClaudeBot 等 1,240 次爬虫噪声',
    },
    seo: {
      title: en ? 'SEO Health · Full-Site Audit Score' : 'SEO 体检 · 全站健康得分演进',
      badge: en ? '+8 pts vs last scan' : '较上次扫描 +8 分',
      path: 'M0 78 C 50 76, 90 64, 140 60 C 190 56, 230 38, 280 34 C 330 30, 370 20, 420 18',
      insight: en
        ? 'Baize AI: Fixing 2 missing meta descriptions lifted organic CTR'
        : '白泽 AI：补齐 2 篇技术博客的 Meta 摘要后搜索点击率显著提升',
    },
  }[heroMetric];
  const ctaHref = setupRequired ? '/setup' : user ? '/app' : '/login';
  const ctaLabel = setupRequired
    ? en
      ? 'Set Up Instance'
      : '1 分钟初始化实例'
    : user
      ? en
        ? 'Open Workspace'
        : '进入分析工作台'
      : en
        ? 'Sign In'
        : '登录工作台';

  const features = en
    ? [
        {
          icon: Zap,
          title: 'Zero-Config Single Binary / Container',
          desc: 'Powered by native Node 24 SQLite WAL. Deploy via Docker, NAS, or 1Panel in 30 seconds — full features unlocked, no crippled Lite edition.',
        },
        {
          icon: BarChart3,
          title: 'Instant Cross-Filtering Analytics',
          desc: 'Click any page, referrer, country, or device to slice every chart and KPI simultaneously with period-over-period comparison.',
        },
        {
          icon: Sparkles,
          title: 'Baize BYOK AI Analyst',
          desc: 'Connect OpenAI, DeepSeek, Gemini, Claude, or local Ollama. Ask questions grounded directly in your real traffic, funnels, and SEO metrics.',
        },
        {
          icon: SearchCheck,
          title: 'Built-in SEO Health Auditor',
          desc: 'Crawl live site pages for titles, meta tags, H1 hierarchy, canonicals, alt text, robots.txt, sitemap, and TTFB speed with an instant 0–100 score.',
        },
        {
          icon: Bot,
          title: 'AI Search & Crawler Intelligence',
          desc: 'Track traffic coming from ChatGPT, Perplexity, DeepSeek, and monitor GPTBot, ClaudeBot, and Googlebot crawl activity in real time.',
        },
        {
          icon: ShieldCheck,
          title: 'Privacy-First & MIT Tracker (<3KB)',
          desc: 'Cookieless mode, automatic IP masking, Do-Not-Track respect, SPA routing, Core Web Vitals, and zero third-party data leakage.',
        },
      ]
    : [
        {
          icon: Zap,
          title: '零配置开箱即用，全功能无阉割',
          desc: '基于 Node 24 原生 SQLite WAL 引擎，单容器 30 秒部署至 NAS、VPS 或 1Panel，无需折腾复杂数仓即可解锁实时、漏斗、留存与 AI 全部能力。',
        },
        {
          icon: BarChart3,
          title: '全维度秒级交叉筛选',
          desc: '点击任意页面、来源渠道、省市地图或设备浏览器，整个看板即时联动下钻，支持小时/日/周/月粒度与上期环比对照。',
        },
        {
          icon: Sparkles,
          title: '白泽 BYOK AI 分析师',
          desc: '自带密钥接入 DeepSeek、OpenAI、Gemini、Claude 或本地 Ollama，基于站点真实聚合指标回答增长问题、诊断跳出热点与生成周报。',
        },
        {
          icon: SearchCheck,
          title: '内置全站 SEO 健康体检',
          desc: '一键抓取页面标题、描述、H1 层级、Canonical、图片 Alt、robots.txt、Sitemap 与响应耗时，直观呈现 0–100 健康评分与修复清单。',
        },
        {
          icon: Bot,
          title: 'AI 搜索引流与爬虫洞察',
          desc: '自动识别来自 ChatGPT、Perplexity、DeepSeek、Kimi 的推荐流量，并单独追踪 GPTBot、ClaudeBot 与各大搜索引擎爬虫抓取动态。',
        },
        {
          icon: ShieldCheck,
          title: '隐私优先 · 极轻量化追踪脚本',
          desc: 'MIT 协议独立 tracker.js（约 3KB），支持无 Cookie 模式、SPA 自动追踪、Core Web Vitals 性能监控与可选同意横幅，数据完全留在你的服务器。',
        },
      ];

  return (
    <div className="min-h-screen bg-[var(--bz-bg)] text-[var(--bz-ink)] relative overflow-x-clip">
      {/* Subtle Porcelain-Azure Atmospheric Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[960px] h-[520px] rounded-full blur-3xl opacity-35 dark:opacity-20"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(11,105,255,0.38) 0%, rgba(6,182,212,0.22) 45%, transparent 72%)',
        }}
      />

      {/* Top Navigation */}
      <header className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 h-20 flex items-center justify-between">
        <a href="/" className="flex items-center gap-3">
          <img
            src="/brand/baize-head-96.png"
            alt="白泽"
            className="w-9 h-9 rounded-xl object-contain"
          />
          <div>
            <div className="text-[16px] font-bold tracking-tight leading-none">
              {en ? 'Baize Analytics' : '白泽统计'}
            </div>
            <div className="text-[10px] font-semibold tracking-widest text-[var(--bz-accent)] mt-1 leading-none">
              BAIZE 2.0
            </div>
          </div>
        </a>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
            className="bz-btn-ghost text-xs font-semibold"
          >
            <Globe className="w-3.5 h-3.5" />
            {lang === 'zh' ? 'EN' : '中文'}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="bz-btn-ghost p-2"
            aria-label="切换主题"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <a href={ctaHref} className="bz-btn-primary text-xs sm:text-sm py-2 px-4">
            {ctaLabel}
            <ArrowRight className="w-4 h-4" />
          </a>
        </div>
      </header>

      {/* Hero Section */}
      <main className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 pt-10 pb-24">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div
              className="inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold border border-[var(--bz-border)]"
              style={{ background: 'var(--bz-surface)' }}
            >
              <span className="bz-live-dot" />
              <span className="text-[var(--bz-ink-2)]">
                {en
                  ? 'Baize 2.0 · Open-Source Self-Hosted Analytics'
                  : '白泽 2.0 全新重构 · 开源自托管网站分析平台'}
              </span>
            </div>

            <h1 className="text-4xl sm:text-[46px] font-extrabold tracking-tight leading-[1.15] text-[var(--bz-ink)]">
              {en ? (
                <>
                  Own Every Visit.
                  <span className="block bg-gradient-to-r from-[#0b69ff] to-[#06b6d4] bg-clip-text text-transparent">
                    See What Actually Converts.
                  </span>
                </>
              ) : (
                <>
                  把网站流量、SEO 与 AI 洞察
                  <span className="block bg-gradient-to-r from-[#0b69ff] via-[#0284c7] to-[#0d9488] bg-clip-text text-transparent mt-1">
                    牢牢握在自己的服务器里
                  </span>
                </>
              )}
            </h1>

            <p className="text-[15.5px] leading-relaxed text-[var(--bz-ink-2)] max-w-xl">
              {en
                ? 'Fast, privacy-first web analytics, real-time visitor pulse, conversion funnels, built-in SEO site auditing, and a BYOK AI analyst — engineered from scratch in clean TypeScript.'
                : '告别臃肿配置与第三方隐私采集。白泽 2.0 以极简架构提供实时访客脉动、全维度交叉分析、转化漏斗、留存矩阵、内置 SEO 体检与 BYOK AI 分析师，让每一个独立站点都拥有旗舰级数据驾驶舱。'}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a href={ctaHref} className="bz-btn-primary px-6 py-3 text-[15px]">
                {ctaLabel}
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="https://github.com/bocmiao/baize-analytics"
                target="_blank"
                rel="noreferrer"
                className="bz-btn-secondary px-5 py-3 text-sm"
              >
                <Code2 className="w-4 h-4" />
                GitHub 仓库
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-[var(--bz-ink-3)]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--bz-teal)]" />
                AGPL-3.0 开源 · Tracker MIT
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--bz-teal)]" />
                单文件 SQLite 零运维
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--bz-teal)]" />
                无 Cookie 隐私模式
              </span>
            </div>
          </div>

          {/* Live-feel Product Preview Card */}
          <div className="lg:col-span-6">
            <div
              className="bz-card p-5 sm:p-6 relative overflow-hidden"
              style={{ boxShadow: 'var(--bz-shadow-pop)' }}
            >
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--bz-border)]">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/brand/baize-head-96.png"
                    alt=""
                    className="w-7 h-7 rounded-lg"
                  />
                  <div>
                    <div className="text-xs font-bold text-[var(--bz-ink)]">demo.baize.dev</div>
                    <div className="text-[11px] text-[var(--bz-ink-3)]">近 30 天 · 同比上一周期</div>
                  </div>
                </div>
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
                  style={{ background: 'var(--bz-teal-soft)', color: 'var(--bz-teal)' }}
                >
                  <span className="bz-live-dot" />
                  24 在线
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 my-4">
                {[
                  { id: 'pv' as const, label: en ? 'Pageviews' : '浏览量 PV', val: '48,920', delta: '+24.6%' },
                  { id: 'uv' as const, label: en ? 'Visitors' : '独立访客 UV', val: '14,280', delta: '+18.2%' },
                  { id: 'seo' as const, label: en ? 'SEO Score' : 'SEO 健康分', val: '92 / 100', delta: en ? 'Good' : '优' },
                ].map((kpi) => {
                  const selected = heroMetric === kpi.id;
                  return (
                    <button
                      key={kpi.id}
                      type="button"
                      onClick={() => setHeroMetric(kpi.id)}
                      className={`rounded-xl p-3 border text-left transition-all duration-200 ${
                        selected
                          ? 'border-[var(--bz-accent)] ring-2 ring-[var(--bz-accent)]/25 bg-[var(--bz-accent-soft)]/30 -translate-y-0.5'
                          : 'border-[var(--bz-border)] bg-[var(--bz-surface-hover)] hover:border-[var(--bz-border-strong)]'
                      }`}
                    >
                      <div className="text-[11px] text-[var(--bz-ink-3)]">{kpi.label}</div>
                      <div className="text-lg font-bold tabular-nums mt-1 text-[var(--bz-ink)]">{kpi.val}</div>
                      <div className="text-[11px] font-semibold text-[var(--bz-teal)] mt-0.5">
                        {kpi.delta}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Stylized SVG Trend Preview */}
              <div className="rounded-xl border border-[var(--bz-border)] p-3.5 bg-[var(--bz-surface)]">
                <div className="flex items-center justify-between text-[11px] text-[var(--bz-ink-3)] mb-2">
                  <span>{heroCurves.title}</span>
                  <span className="text-[var(--bz-accent)] font-medium flex items-center gap-1">
                    <Activity className="w-3 h-3" /> {heroCurves.badge}
                  </span>
                </div>
                <svg viewBox="0 0 420 110" className="w-full h-24 overflow-visible" aria-hidden="true">
                  <defs>
                    <linearGradient id="heroArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0b69ff" stopOpacity="0.26" />
                      <stop offset="100%" stopColor="#0b69ff" stopOpacity="0.01" />
                    </linearGradient>
                  </defs>
                  <path
                    d={`${heroCurves.path} L 420 110 L 0 110 Z`}
                    fill="url(#heroArea)"
                    className="transition-all duration-500"
                  />
                  <path
                    d={heroCurves.path}
                    fill="none"
                    stroke="#0b69ff"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    className="transition-all duration-500"
                  />
                  <path
                    d="M0 98 C 45 94, 75 84, 115 86 C 155 88, 190 68, 240 72 C 290 76, 340 54, 420 52"
                    fill="none"
                    stroke="#94a3b8"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                  />
                </svg>
              </div>

              <div
                key={heroMetric}
                className="bz-tab-enter mt-3 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                style={{ background: 'var(--bz-accent-soft)', color: 'var(--bz-accent)' }}
              >
                <span className="flex items-center gap-2 font-medium truncate">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  {heroCurves.insight}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Capabilities Bento Grid */}
        <section className="mt-24">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              {en ? 'Everything You Need, Nothing You Don’t' : '克制而完整，专为独立开发者与站点团队打造'}
            </h2>
            <p className="text-sm text-[var(--bz-ink-2)] mt-2.5">
              {en
                ? 'Re-architected from the ground up — clean single-stack codebase, instant insights, and refined craft.'
                : '从底层存储到每一像素的交互彻底重写，去除冗杂包袱，只保留真正有价值的数据能力。'}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {features.map((feat) => {
              const Icon = feat.icon;
              return (
                <article key={feat.title} className="bz-card p-6 hover:border-[var(--bz-accent)]/40 transition-colors">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
                    style={{ background: 'var(--bz-accent-soft)', color: 'var(--bz-accent)' }}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-[15.5px] font-semibold text-[var(--bz-ink)]">{feat.title}</h3>
                  <p className="text-[13.5px] leading-relaxed text-[var(--bz-ink-2)] mt-2">
                    {feat.desc}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Footer */}
        <footer className="mt-20 pt-8 border-t border-[var(--bz-border)] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--bz-ink-3)]">
          <div className="flex items-center gap-2.5">
            <img src="/brand/baize-head-96.png" alt="" className="w-5 h-5" />
            <span className="font-semibold text-[var(--bz-ink-2)]">白泽统计 Baize Analytics 2.0</span>
            <span>·</span>
            <span>AGPL-3.0 / MIT Tracker</span>
          </div>
          <div className="flex items-center gap-5">
            <span>QQ 交流群：2639496</span>
            <a
              href="https://github.com/bocmiao/baize-analytics"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[var(--bz-ink)]"
            >
              GitHub
            </a>
            <a href={ctaHref} className="text-[var(--bz-accent)] font-medium hover:underline">
              {ctaLabel}
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}
