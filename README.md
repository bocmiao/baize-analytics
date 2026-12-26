<p align="center">
  <img src="public/brand/baize-head.png" width="72" height="72" alt="白泽 Baize Analytics">
</p>

<h1 align="center">白泽统计 · Baize Analytics 2.0</h1>

<p align="center">
  <strong>自托管、隐私优先、零配置开箱即用的网站流量分析、SEO 体检与 BYOK AI 洞察平台</strong>
</p>

<p align="center">
  <a href="README.en.md">English</a> ·
  <a href="#核心能力">核心能力</a> ·
  <a href="#快速部署">快速部署</a> ·
  <a href="#架构亮点">架构亮点</a> ·
  <a href="#交流与反馈">QQ 交流群</a>
</p>

---

## 为什么全面重构为 2.0？

白泽 2.0 是一次**彻底的架构与视觉重塑**：

- **单一极简全栈，告别三套后端割裂**：彻底移除旧版冗杂的 ClickHouse 状态机、阉割版 Lite 与独立 PHP 重写，统一为一套清晰、标准、易维护的 **TypeScript + Fastify 5 + Node 24 原生 SQLite WAL + React 19 + Tailwind CSS v4** 全栈架构。
- **零外部数据库依赖，全功能无阉割**：无需部署 PostgreSQL / Redis / ClickHouse，单容器或一条 `npm run dev` 命令即可解锁**实时脉动大屏、中国省市热力地图、漏斗、留存热力图、Core Web Vitals、SEO 体检、BYOK AI 分析师、公开分享与徽章**全部能力。
- **全新「青瓷白 × 曜石夜」设计语言**：围绕白泽品牌视觉构建统一 Design System，导航从 45+ 碎片菜单收敛为 9 大高凝聚力工作区，支持任意维度点击全局交叉筛选与极佳的深色/浅色与移动端体验。
- **AI 与 SEO 回归一线体验**：把 **白泽 BYOK AI 分析师** 与 **全站 SEO 健康体检** 置于工作台核心入口，同时内置「一键生成演示站点」方便首次评估。

---

## 核心能力

- **多站点全站汇总看板**：一屏总览名下全部应用/站点的 **总计（今日 / 昨日 / 本月）** 与单站 **今日 / 昨日** 独立 IP、浏览量 (PV)、访客数 (UV)、7 日趋势、代码安装检测及报表/配置/分享快捷直达。
- **全维度流量概览、今日实时脉搏与交叉筛选**：内置今日实时脉搏与全天流量预测、趋势图里程碑标注（版本发布/推广复盘）、日期节点一键下钻 24 小时分时曲线；点击任意页面、来源、省市地图或设备即可联动过滤全局报表。
- **实时大屏与 SSE 毫秒推送**：近 5 分钟 / 15 分钟活跃在线人数、30 分钟逐分钟脉冲直方图与实时访客事件流。
- **来源与 UTM 推广中心**：自动识别直接访问、搜索引擎、**AI 助手推荐（ChatGPT / Perplexity / DeepSeek / Claude / Kimi）**、社交媒体与付费渠道；内置国内外渠道一键 UTM 链接生成器与本地高清二维码。
- **内容完读率与 Core Web Vitals 性能**：受访页面单页深度洞察抽屉、**25% → 50% → 75% → 100% 文章阅读完读率漏斗**、自定义目录归类、404 失效页监测、外链与下载统计，以及 LCP / INP / CLS / TTFB / FCP 性能评级。
- **访客地域地图与离线 `ip2region` 定位**：内置离线中国省市 GeoJSON 交互热力地图，支持 CDN 地域头与离线 `ip2region`（IPv4/IPv6 XDB）双引擎省市/运营商识别，数据完全本地闭环。
- **转化、漏斗与留存矩阵**：自定义事件与属性拆解、页面/事件转化目标（含渠道归因）、多步骤转化漏斗、Day 0–Day 7 留存热力图与高频页面流转路径。
- **AI 爬虫监控与 `robots.txt` 生成器**：自动剥离并独立统计 GPTBot、ClaudeBot、Bytespider、PerplexityBot、Googlebot、Baiduspider 等抓取动态，支持一键生成 AI 语料屏蔽或开放搜索规则。
- **内置 SEO 站点健康体检**：实时抓取目标站点多页，检测 Title、Meta、H1、Canonical、Viewport、Open Graph、图片 Alt、robots.txt、sitemap.xml 与响应速度，支持历史扫描对比与 0–100 综合健康分。
- **白泽 BYOK AI 分析师**：兼容 DeepSeek、OpenAI、Google Gemini、Anthropic、OpenRouter 与本地 Ollama，AES-256-GCM 本地加密保存密钥，自动注入站点真实聚合数据回答增长问题。
- **零运维焦虑热备份、4 款实时徽章与全局快捷键**：支持 SQLite `VACUUM INTO` **一键单文件热备份下载**、站长浏览器一键免统计、4 款风格实时 SVG 博客徽章、飞书/企微/钉钉/Bark Webhook 推送，以及 `⌘K` 命令面板与全键盘单键快捷键（按 `?` 查看）。

---

## 快速部署

### 方式一：Docker Compose（推荐，NAS / VPS / 1Panel 30 秒上线）

```bash
git clone https://github.com/bocmiao/baize-analytics.git
cd baize-analytics
docker compose up -d --build
```

启动后访问 `http://localhost:3000`，按照 1 步引导创建管理员账号（支持一键生成 30 天官方演示站点数据体验）。

### 方式二：本地 Node.js 24 运行与开发

环境要求：**Node.js >= 24**（内置 `node:sqlite`，零 C++ 原生编译依赖）。

```bash
npm install
npm run build
npm start
```

开发模式（热重载前后端）：

```bash
# 终端 1：后端 API (默认监听 127.0.0.1:3000)
npm run dev

# 终端 2：前端 Vite 开发服务 (默认 http://127.0.0.1:5173)
npm run dev:web
```

---

## 接入网站追踪代码

在站点设置页面复制一行异步脚本粘贴至目标网站的 `<head>` 中：

```html
<script defer src="https://your-baize-domain/tracker.js" data-site-id="bz_xxxxxxxxxxxx"></script>
```

- 体积约 **2.5 KB gzipped**，MIT 开源许可，零第三方依赖。
- 自动支持 SPA（React / Vue / Next.js）路由切换、页面停留时长、滚动深度、外链点击、文件下载、404 页面与 Core Web Vitals。
- 自定义事件与收入上报：

```js
window.baize?.track('signup', { plan: 'pro' });
window.baize?.trackRevenue(99, 'CNY', 'order_1001');
```

---

## 架构亮点

```text
baize-analytics/
├── packages/
│   ├── tracker/          # MIT 轻量浏览器采集脚本 (<3KB gzipped)
│   └── geography/        # 离线中国省市 GeoJSON 地图数据
├── server/               # 干净模块化的 Fastify 5 + Node 24 SQLite WAL 后端
│   ├── db/               # 规范化 Schema、SQLite 封装与演示数据生成器
│   ├── services/         # Auth / Collector / Analytics / Conversion / SEO / AI
│   └── routes/           # 清晰的 REST + SSE API 路由层
├── web/                  # React 19 + Tailwind CSS v4 + ECharts 6 + Lucide SPA
│   └── src/              # 统一 Design Tokens、复用组件与 11 个精炼页面
├── shared/               # 前后端共享的严格 TypeScript 契约类型
├── plugins/wordpress/    # WordPress 快捷接入插件
└── tests/                # Vitest 单元测试与端到端 API 集成测试
```

---

## 常用环境变量

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `HOST` | `127.0.0.1`（Docker 中为 `0.0.0.0`） | 服务监听地址 |
| `PORT` | `3000` | 服务端口 |
| `DATA_DIR` | `./data` | SQLite 数据库与 AES 主密钥持久化目录 |
| `PUBLIC_URL` | `http://localhost:3000` | 公网访问根地址（用于 Cookie Secure 与分享链接） |
| `TRUSTED_PROXIES` | `false`（Docker 中为 `true`） | 反向代理信任设置，确保准确读取访客 IP |
| `SETUP_TOKEN` | 留空 | 可选：公网首次初始化保护口令 |

---

## 交流与反馈

- **QQ 交流群：2639496**
- 问题反馈与建议：欢迎提交 [GitHub Issue](https://github.com/bocmiao/baize-analytics/issues) 或 Pull Request。

## 开源许可

- 应用主体采用 **AGPL-3.0-only**，详见 [LICENSE](LICENSE)。
- 网站追踪脚本 `packages/tracker` 采用 **MIT** 许可，可自由嵌入任何商业或个人网站。
