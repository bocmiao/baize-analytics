import type { BaizeDatabase } from '../db/database.js';
import type { AiChatMessage, AiProviderSettings } from '../../shared/types.js';
import { decryptSecret, encryptSecret, maskSecret, newId } from '../utils/crypto.js';
import { AnalyticsService, resolveDateBounds } from './analytics.js';
import { ConversionService } from './conversion.js';
import { SeoService } from './seo.js';
import { badRequest } from '../utils/errors.js';

export const PROVIDER_PRESETS: Record<
  AiProviderSettings['provider'],
  { label: string; baseUrl: string; defaultModel: string; models: string[] }
> = {
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'o4-mini'],
  },
  deepseek: {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
  },
  gemini: {
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro'],
  },
  anthropic: {
    label: 'Anthropic (OpenAI Compat / Proxy)',
    baseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-3-5-sonnet-latest',
    models: ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest'],
  },
  openrouter: {
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    models: ['openai/gpt-4o-mini', 'anthropic/claude-3.5-sonnet', 'deepseek/deepseek-chat'],
  },
  ollama: {
    label: 'Ollama 本地模型',
    baseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'qwen2.5:14b',
    models: ['qwen2.5:14b', 'llama3.1:8b', 'deepseek-r1:14b'],
  },
  custom: {
    label: '自定义 OpenAI 兼容接口',
    baseUrl: '',
    defaultModel: '',
    models: [],
  },
};

interface AiSettingsRow {
  site_id: string;
  provider: AiProviderSettings['provider'];
  base_url: string;
  model: string;
  api_key_enc: string;
  enabled: number;
  updated_at: number;
}

export class AiService {
  private readonly analytics: AnalyticsService;
  private readonly conversions: ConversionService;
  private readonly seo: SeoService;

  constructor(
    private readonly db: BaizeDatabase,
    private readonly masterKey: Buffer,
  ) {
    this.analytics = new AnalyticsService(db);
    this.conversions = new ConversionService(db);
    this.seo = new SeoService(db);
  }

  getSettings(siteId: string): AiProviderSettings {
    const row = this.db.get<AiSettingsRow>('SELECT * FROM ai_settings WHERE site_id = ?', siteId);
    if (!row) {
      return {
        configured: false,
        provider: 'deepseek',
        baseUrl: PROVIDER_PRESETS.deepseek.baseUrl,
        model: PROVIDER_PRESETS.deepseek.defaultModel,
        enabled: true,
        maskedKey: '',
        updatedAt: null,
      };
    }

    let maskedKey = '';
    if (row.api_key_enc) {
      try {
        maskedKey = maskSecret(decryptSecret(row.api_key_enc, this.masterKey));
      } catch {
        maskedKey = '••••••••';
      }
    }

    return {
      configured: Boolean(row.base_url && row.model && (row.api_key_enc || row.provider === 'ollama')),
      provider: row.provider,
      baseUrl: row.base_url,
      model: row.model,
      enabled: Boolean(row.enabled),
      maskedKey,
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  saveSettings(
    siteId: string,
    input: {
      provider: AiProviderSettings['provider'];
      baseUrl: string;
      model: string;
      apiKey?: string;
      enabled?: boolean;
    },
  ): AiProviderSettings {
    const existing = this.db.get<AiSettingsRow>('SELECT * FROM ai_settings WHERE site_id = ?', siteId);
    const trimmedBase = input.baseUrl.trim().replace(/\/$/, '');
    if (!/^https?:\/\//i.test(trimmedBase)) {
      throw badRequest('模型接口 Base URL 必须以 http:// 或 https:// 开头');
    }

    const encryptedKey =
      input.apiKey && input.apiKey.trim()
        ? encryptSecret(input.apiKey.trim(), this.masterKey)
        : existing?.api_key_enc ?? '';

    const now = Date.now();
    this.db.run(
      `INSERT INTO ai_settings(site_id, provider, base_url, model, api_key_enc, enabled, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(site_id) DO UPDATE SET
         provider = excluded.provider,
         base_url = excluded.base_url,
         model = excluded.model,
         api_key_enc = excluded.api_key_enc,
         enabled = excluded.enabled,
         updated_at = excluded.updated_at`,
      siteId,
      input.provider,
      trimmedBase,
      input.model.trim(),
      encryptedKey,
      input.enabled === false ? 0 : 1,
      now,
    );

    return this.getSettings(siteId);
  }

  listMessages(siteId: string): AiChatMessage[] {
    const rows = this.db.all<{
      id: string;
      role: 'user' | 'assistant';
      content: string;
      model: string | null;
      tokens_used: number | null;
      grounded_range_json: string | null;
      created_at: number;
    }>('SELECT * FROM ai_messages WHERE site_id = ? ORDER BY created_at ASC LIMIT 60', siteId);

    return rows.map((r) => ({
      id: r.id,
      role: r.role,
      content: r.content,
      model: r.model ?? undefined,
      tokensUsed: r.tokens_used ?? undefined,
      groundedRange: r.grounded_range_json
        ? (JSON.parse(r.grounded_range_json) as { from: string; to: string })
        : undefined,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  clearMessages(siteId: string) {
    this.db.run('DELETE FROM ai_messages WHERE site_id = ?', siteId);
  }

  private buildSiteBriefing(siteId: string, siteName: string, domain: string, timezone: string, from?: string, to?: string) {
    const bounds = resolveDateBounds(from, to);
    const overview = this.analytics.getOverview(siteId, timezone, bounds, {}, true);
    const vitals = this.analytics.getVitals(siteId, bounds);
    const bots = this.analytics.getBotStats(siteId, bounds);
    const events = this.analytics.queryEvents(siteId, bounds.fromMs, bounds.toMs);
    const funnels = this.conversions.evaluateFunnels(siteId, events);
    const latestSeo = this.seo.listScans(siteId)[0] ?? null;

    return {
      range: { from: bounds.fromIso.slice(0, 10), to: bounds.toIso.slice(0, 10) },
      overview,
      vitals,
      bots,
      funnels,
      latestSeo,
      contextJson: JSON.stringify(
        {
          site: { name: siteName, domain, timezone },
          dateRange: { from: bounds.fromIso.slice(0, 10), to: bounds.toIso.slice(0, 10) },
          kpis: overview.totals,
          periodDeltaPercent: overview.delta,
          topPages: overview.topPages.slice(0, 8).map((p) => ({
            path: p.key,
            pv: p.pv,
            uv: p.uv,
            bounceRate: `${Math.round(p.bounceRate * 100)}%`,
            avgDurationSec: p.avgDuration,
          })),
          topSources: overview.topSources.slice(0, 6).map((s) => ({
            channel: s.label,
            pv: s.pv,
            share: `${s.share}%`,
          })),
          topRegions: overview.topRegions.slice(0, 6).map((r) => ({
            region: r.label,
            pv: r.pv,
            share: `${r.share}%`,
          })),
          devices: overview.devices.map((d) => ({ device: d.label, share: `${d.share}%` })),
          goals: overview.goals,
          funnels: funnels.map((f) => ({
            name: f.name,
            overallRate: `${f.overallConversionRate}%`,
            steps: f.steps.map((s) => ({ label: s.label, visitors: s.visitors, rate: `${s.stepRate}%` })),
          })),
          webVitals: vitals.summary.filter((v) => v.samples > 0).map((v) => ({
            metric: v.metric,
            p75: v.p75,
            rating: v.rating,
          })),
          crawlers: {
            total: bots.totalHits,
            aiCrawlers: bots.aiCrawlerHits,
            searchCrawlers: bots.searchCrawlerHits,
          },
          seoAudit: latestSeo
            ? {
                score: latestSeo.score,
                criticalIssues: latestSeo.criticalCount,
                warnings: latestSeo.warningCount,
                topIssues: latestSeo.issues.filter((i) => i.severity !== 'pass').slice(0, 5).map((i) => i.title),
              }
            : null,
        },
        null,
        2,
      ),
    };
  }

  private buildLocalFallbackAnswer(
    question: string,
    briefing: ReturnType<AiService['buildSiteBriefing']>,
  ): string {
    const { overview, vitals, bots, latestSeo, funnels, range } = briefing;
    const t = overview.totals;
    const d = overview.delta;
    const deltaStr = (v: number | null | undefined) =>
      v === null || v === undefined ? '无上期基线' : `${v >= 0 ? '+' : ''}${v}%`;

    const topPage = overview.topPages[0];
    const topSrc = overview.topSources[0];
    const poorVitals = vitals.summary.filter((v) => v.rating === 'poor' || v.rating === 'needs-improvement');

    const lines: string[] = [
      `### 白泽本地实时诊断（${range.from} ~ ${range.to}）`,
      '',
      `> 当前尚未配置外部大模型 API Key，以下结论由 **白泽内置分析引擎** 基于站点真实聚合数据实时生成。配置 BYOK 密钥后可解锁深度自由追问与长文策略推演。`,
      '',
      `**1. 核心流量态势**`,
      `- 累计浏览量 **${t.pv.toLocaleString()} PV**（环比 ${deltaStr(d?.pv)}），独立访客 **${t.uv.toLocaleString()} UV**（环比 ${deltaStr(d?.uv)}），会话 **${t.sessions.toLocaleString()}** 次。`,
      `- 整体跳出率 **${(t.bounceRate * 100).toFixed(1)}%**，平均停留时长 **${t.avgDuration} 秒**，人均浏览 **${t.avgPagesPerSession}** 页。`,
    ];

    if (topSrc || topPage) {
      lines.push('', '**2. 获客与内容焦点**');
      if (topSrc) {
        lines.push(`- 头部来源为 **${topSrc.label}**，贡献 **${topSrc.share}%**（${topSrc.pv.toLocaleString()} PV）。`);
      }
      if (topPage) {
        lines.push(`- 最热页面为 \`${topPage.key}\`（${topPage.pv.toLocaleString()} PV，跳出率 ${(topPage.bounceRate * 100).toFixed(1)}%）。`);
      }
    }

    if (funnels.length > 0 || overview.goals.length > 0) {
      lines.push('', '**3. 转化与漏斗观察**');
      for (const f of funnels.slice(0, 2)) {
        lines.push(`- 漏斗「${f.name}」全程转化率 **${f.overallConversionRate}%**（入口 ${f.steps[0]?.visitors ?? 0} → 完成 ${f.steps[f.steps.length - 1]?.visitors ?? 0}）。`);
      }
      for (const g of overview.goals.slice(0, 3)) {
        lines.push(`- 目标「${g.name}」达成 **${g.conversions}** 次（会话转化率 ${g.conversionRate}%）。`);
      }
    }

    lines.push('', '**4. SEO、性能与 AI 爬虫建议**');
    if (latestSeo) {
      lines.push(`- 最近一次 SEO 体检得分 **${latestSeo.score}/100**（严重问题 ${latestSeo.criticalCount} 项，警告 ${latestSeo.warningCount} 项）。`);
    } else {
      lines.push('- 尚未执行 SEO 体检，建议前往「SEO 体检」运行一次全站扫描。');
    }
    if (poorVitals.length > 0) {
      lines.push(`- 性能关注项：${poorVitals.map((v) => `${v.metric} p75=${v.p75}`).join('、')}，建议针对首屏资源与图片进行优化。`);
    }
    if (bots.aiCrawlerHits > 0) {
      lines.push(`- 捕获到 **${bots.aiCrawlerHits}** 次 AI 爬虫访问（GPTBot / ClaudeBot 等），说明站点正被主流大模型索引，保持结构化标题与清晰语义将持续放大 AI 搜索引流。`);
    }

    if (question.trim()) {
      lines.push('', `*针对你的提问「${question.slice(0, 80)}」，在右上角点击「接入 BYOK 模型」填入 DeepSeek / OpenAI / Gemini / Ollama 密钥即可获得更具针对性的深度分析。*`);
    }

    return lines.join('\n');
  }

  async ask(
    siteId: string,
    siteName: string,
    domain: string,
    timezone: string,
    question: string,
    range?: { from?: string; to?: string },
  ): Promise<{ userMessage: AiChatMessage; assistantMessage: AiChatMessage }> {
    const trimmed = question.trim();
    if (!trimmed) throw badRequest('请输入分析问题');

    const briefing = this.buildSiteBriefing(siteId, siteName, domain, timezone, range?.from, range?.to);
    const now = Date.now();
    const userMsgId = newId();

    this.db.run(
      `INSERT INTO ai_messages(id, site_id, role, content, grounded_range_json, created_at)
       VALUES (?, ?, 'user', ?, ?, ?)`,
      userMsgId,
      siteId,
      trimmed,
      JSON.stringify(briefing.range),
      now,
    );

    const row = this.db.get<AiSettingsRow>('SELECT * FROM ai_settings WHERE site_id = ?', siteId);
    const hasConfiguredProvider =
      row && row.enabled && row.base_url && row.model && (row.api_key_enc || row.provider === 'ollama');

    let answerText = '';
    let usedModel = 'baize-local-engine';
    let tokensUsed = 0;

    if (hasConfiguredProvider) {
      const apiKey = row.api_key_enc ? decryptSecret(row.api_key_enc, this.masterKey) : 'ollama';
      const endpoint = row.base_url.endsWith('/chat/completions')
        ? row.base_url
        : `${row.base_url}/chat/completions`;

      const systemPrompt = [
        '你是「白泽 Baize AI」，一位专业、敏锐且克制的网站增长与数据分析顾问。',
        '请严格基于提供的站点真实聚合统计数据（JSON）回答用户问题，严禁编造数据中不存在的数字。',
        '回答使用简洁清晰的 Markdown（核心结论先行，分点列出数据支撑与可执行优化动作）。',
        '如果某项指标样本为 0 或未采集，请坦诚说明并给出采集建议。',
        '',
        '当前站点实时聚合数据上下文：',
        briefing.contextJson,
      ].join('\n');

      const recentHistory = this.listMessages(siteId).slice(-8, -1);
      const messages = [
        { role: 'system', content: systemPrompt },
        ...recentHistory.map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: trimmed },
      ];

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45_000);
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: row.model,
            messages,
            temperature: 0.35,
            max_tokens: 1500,
          }),
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          throw new Error(`模型服务返回 HTTP ${res.status}: ${errText.slice(0, 200)}`);
        }

        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
          usage?: { total_tokens?: number };
          model?: string;
        };
        answerText = data.choices?.[0]?.message?.content?.trim() || '模型未返回内容，请重试。';
        usedModel = data.model || row.model;
        tokensUsed = data.usage?.total_tokens ?? 0;
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        answerText = `> 外部模型调用失败（${reason}），已自动回退到白泽本地引擎为你生成实时数据诊断。\n\n${this.buildLocalFallbackAnswer(trimmed, briefing)}`;
        usedModel = 'baize-local-fallback';
      } finally {
        clearTimeout(timer);
      }
    } else {
      answerText = this.buildLocalFallbackAnswer(trimmed, briefing);
    }

    const assistantMsgId = newId();
    const replyTs = Date.now();
    this.db.run(
      `INSERT INTO ai_messages(id, site_id, role, content, model, tokens_used, grounded_range_json, created_at)
       VALUES (?, ?, 'assistant', ?, ?, ?, ?, ?)`,
      assistantMsgId,
      siteId,
      answerText,
      usedModel,
      tokensUsed,
      JSON.stringify(briefing.range),
      replyTs,
    );

    return {
      userMessage: {
        id: userMsgId,
        role: 'user',
        content: trimmed,
        groundedRange: briefing.range,
        createdAt: new Date(now).toISOString(),
      },
      assistantMessage: {
        id: assistantMsgId,
        role: 'assistant',
        content: answerText,
        model: usedModel,
        tokensUsed,
        groundedRange: briefing.range,
        createdAt: new Date(replyTs).toISOString(),
      },
    };
  }
}
