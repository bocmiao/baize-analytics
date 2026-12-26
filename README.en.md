<p align="center">
  <img src="public/brand/baize-head.png" width="72" height="72" alt="Baize Analytics">
</p>

<h1 align="center">Baize Analytics 2.0</h1>

<p align="center">
  <strong>Self-hosted, privacy-first, zero-config web analytics, SEO site auditor, and BYOK AI analyst.</strong>
</p>

<p align="center">
  <a href="README.md">简体中文</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#features">Features</a>
</p>

---

## Features

- **Single-Stack Zero-Config Self-Hosting**: Built on TypeScript, Fastify 5, Node 24 native SQLite (WAL mode), React 19, Tailwind CSS v4, and ECharts 6. Full features out of the box with a single Docker container or `npm start`.
- **Interactive Cross-Filtering Dashboard**: Click any page, referrer, country/province map region, device, or browser to slice all KPIs and trends simultaneously with period-over-period deltas.
- **Realtime Pulse & Live SSE Stream**: Active visitors (5m/15m), 30-minute minute-by-minute bar chart, and real-time visitor stream.
- **AI Search & Bot Intelligence**: Automatically identifies referrals from ChatGPT, Perplexity, DeepSeek, Claude, and Kimi, and tracks GPTBot, ClaudeBot, Googlebot, and Baiduspider crawl activity separately.
- **Conversions, Funnels & Cohort Retention**: Custom events with property drilldowns, page/event goals, multi-step funnels, Day 0–7 cohort retention heatmap, and page transition journeys.
- **Core Web Vitals & Built-in SEO Auditor**: Real-user LCP/INP/CLS/TTFB/FCP p75 monitoring plus a live multi-page SEO health scanner with 0–100 scoring.
- **Baize BYOK AI Analyst**: Bring your own OpenAI, DeepSeek, Gemini, Anthropic, OpenRouter, or local Ollama key — grounded directly in aggregated site metrics with zero PII exposure.
- **Public Shares, SVG Badges & Exports**: Password-protected share links, embeddable SVG visitor badges, team roles, API keys, webhooks, and CSV/JSON exports.

## Quick Start

### Docker Compose

```bash
git clone https://github.com/bocmiao/baize-analytics.git
cd baize-analytics
docker compose up -d --build
```

Open `http://localhost:3000` to create your admin account (with optional 1-click 30-day demo site generation).

### Local Development (Node.js 24+)

```bash
npm install
npm run build
npm start
```

## License

- Core application: **AGPL-3.0-only** ([LICENSE](LICENSE))
- Browser tracker (`packages/tracker`): **MIT** ([packages/tracker/LICENSE](packages/tracker/LICENSE))
