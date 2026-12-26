import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Cpu,
  KeyRound,
  Send,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { AiChatMessage, AiProviderSettings } from '@shared/types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import { Badge, Card, Modal } from '@/components/ui/Primitives';

interface PresetInfo {
  label: string;
  baseUrl: string;
  defaultModel: string;
  models: string[];
}

const QUICK_PROMPTS = [
  '总结当前周期的核心流量变化，指出最值得关注的增长与风险点',
  '哪些热门页面跳出率偏高？结合内容和性能指标给出可落地优化建议',
  '分析来自 ChatGPT、Perplexity、DeepSeek 等 AI 搜索与爬虫的表现',
  '基于当前转化目标、漏斗和 SEO 体检结果，生成一份本周行动清单',
];

function SimpleMarkdown({ content }: { content: string }) {
  const lines = content.split('\n');
  return (
    <div className="space-y-1.5 text-[13.5px] leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="text-[14.5px] font-bold text-[var(--bz-ink)] pt-1">
              {trimmed.slice(4)}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={idx} className="text-[15px] font-bold text-[var(--bz-ink)] pt-1">
              {trimmed.slice(3)}
            </h3>
          );
        }
        if (trimmed.startsWith('> ')) {
          return (
            <blockquote
              key={idx}
              className="border-l-2 border-[var(--bz-accent)] pl-3 py-1 text-xs text-[var(--bz-ink-2)] rounded-r-lg"
              style={{ background: 'var(--bz-accent-soft)' }}
            >
              {renderInline(trimmed.slice(2))}
            </blockquote>
          );
        }
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span className="text-[var(--bz-accent)] font-bold">•</span>
              <span>{renderInline(trimmed.slice(2))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInline(trimmed)}</p>;
      })}
    </div>
  );
}

function renderInline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-[var(--bz-ink)]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded-md font-mono text-xs bg-[var(--bz-surface-muted)] text-[var(--bz-accent)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export function AiCopilotPage() {
  const { activeSite, from, to, notify } = useApp();
  const [settings, setSettings] = useState<AiProviderSettings | null>(null);
  const [presets, setPresets] = useState<Record<string, PresetInfo>>({});
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);

  const [formProvider, setFormProvider] = useState<AiProviderSettings['provider']>('deepseek');
  const [formBaseUrl, setFormBaseUrl] = useState('');
  const [formModel, setFormModel] = useState('');
  const [formApiKey, setFormApiKey] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!activeSite) return;
    Promise.all([
      apiFetch<{ settings: AiProviderSettings; presets: Record<string, PresetInfo> }>(
        `/api/sites/${activeSite.id}/ai/config`,
      ),
      apiFetch<{ messages: AiChatMessage[] }>(`/api/sites/${activeSite.id}/ai/messages`),
    ]).then(([cfg, hist]) => {
      setSettings(cfg.settings);
      setPresets(cfg.presets);
      setFormProvider(cfg.settings.provider);
      setFormBaseUrl(cfg.settings.baseUrl);
      setFormModel(cfg.settings.model);
      setMessages(hist.messages);
    });
  }, [activeSite]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, asking]);

  if (!activeSite) return null;

  async function askQuestion(questionText: string) {
    const q = questionText.trim();
    if (!q || asking) return;
    setAsking(true);
    setInput('');
    try {
      const res = await apiFetch<{ userMessage: AiChatMessage; assistantMessage: AiChatMessage }>(
        `/api/sites/${activeSite!.id}/ai/ask`,
        {
          method: 'POST',
          body: { question: q, from, to },
        },
      );
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
    } catch (err) {
      notify(err instanceof Error ? err.message : '分析请求失败', 'error');
    } finally {
      setAsking(false);
    }
  }

  async function saveProviderConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await apiFetch<{ settings: AiProviderSettings }>(
        `/api/sites/${activeSite!.id}/ai/config`,
        {
          method: 'PUT',
          body: {
            provider: formProvider,
            baseUrl: formBaseUrl,
            model: formModel,
            apiKey: formApiKey.trim() || undefined,
            enabled: true,
          },
        },
      );
      setSettings(res.settings);
      setFormApiKey('');
      setConfigOpen(false);
      notify('BYOK AI 模型配置已加密保存', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '保存失败', 'error');
    } finally {
      setSavingConfig(false);
    }
  }

  async function clearHistory() {
    await apiFetch(`/api/sites/${activeSite!.id}/ai/messages`, { method: 'DELETE' });
    setMessages([]);
    notify('对话记录已清空', 'info');
  }

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <Card padding="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src="/brand/baize-head-96.png"
              alt="白泽 AI"
              className="w-11 h-11 rounded-2xl shrink-0"
            />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-[var(--bz-ink)]">白泽 AI 数据分析师</h2>
                <Badge tone={settings?.configured ? 'teal' : 'accent'}>
                  {settings?.configured
                    ? `BYOK · ${settings.model}`
                    : '内置实时诊断引擎（支持接入 BYOK）'}
                </Badge>
              </div>
              <p className="text-xs text-[var(--bz-ink-2)] mt-1">
                每次提问自动注入当前区间（{from} ~ {to}）的聚合指标、热门页面、转化漏斗与 SEO 体检摘要；绝不外传原始访客 IP 或个人隐私。
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {messages.length > 0 && (
              <button type="button" onClick={() => void clearHistory()} className="bz-btn-ghost text-xs">
                <Trash2 className="w-3.5 h-3.5" />
                清空对话
              </button>
            )}
            <button type="button" onClick={() => setConfigOpen(true)} className="bz-btn-secondary text-xs py-2">
              <Settings2 className="w-4 h-4" />
              {settings?.configured ? '修改模型配置' : '接入 BYOK 模型'}
            </button>
          </div>
        </div>
      </Card>

      {/* Chat Workspace */}
      <Card padding="p-0" className="overflow-hidden flex flex-col min-h-[520px] max-h-[68vh]">
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="py-8 max-w-2xl mx-auto text-center space-y-5">
              <div
                className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center"
                style={{ background: 'var(--bz-accent-soft)', color: 'var(--bz-accent)' }}
              >
                <Sparkles className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--bz-ink)]">
                  问白泽任何关于 {activeSite.name} 的数据问题
                </h3>
                <p className="text-xs text-[var(--bz-ink-2)] mt-1">
                  无需提前配置密钥即可立即运行实时数据诊断；接入 DeepSeek / OpenAI / Gemini / Ollama 后解锁自由深度推理。
                </p>
              </div>
              <div className="grid sm:grid-cols-2 gap-2.5 text-left">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void askQuestion(prompt)}
                    className="rounded-xl border border-[var(--bz-border)] hover:border-[var(--bz-accent)]/50 p-3.5 text-xs text-[var(--bz-ink)] hover:bg-[var(--bz-surface-hover)] transition-all leading-relaxed"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[var(--bz-accent)] mb-1.5" />
                    <div>{prompt}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role === 'assistant' && (
                  <img
                    src="/brand/baize-head-48.png"
                    alt=""
                    className="w-8 h-8 rounded-xl shrink-0 mt-0.5"
                  />
                )}
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-br from-[#0b69ff] to-[#0284c7] text-white text-[13.5px]'
                      : 'border border-[var(--bz-border)] bg-[var(--bz-surface-hover)] text-[var(--bz-ink)]'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                  ) : (
                    <>
                      <SimpleMarkdown content={msg.content} />
                      <div className="mt-2.5 pt-2 border-t border-[var(--bz-border)] flex items-center gap-2 text-[11px] text-[var(--bz-ink-3)]">
                        <Cpu className="w-3 h-3" />
                        <span>{msg.model || 'baize-ai'}</span>
                        {msg.groundedRange && (
                          <span>
                            · 数据区间 {msg.groundedRange.from} ~ {msg.groundedRange.to}
                          </span>
                        )}
                        {msg.tokensUsed ? <span>· {msg.tokensUsed} tokens</span> : null}
                      </div>
                    </>
                  )}
                </div>
              </div>
            ))
          )}

          {asking && (
            <div className="flex items-center gap-3">
              <img src="/brand/baize-head-48.png" alt="" className="w-8 h-8 rounded-xl animate-pulse" />
              <div className="rounded-2xl border border-[var(--bz-border)] bg-[var(--bz-surface-hover)] px-4 py-3 text-xs text-[var(--bz-ink-2)] flex items-center gap-2">
                <Bot className="w-4 h-4 text-[var(--bz-accent)] animate-bounce" />
                白泽正在聚合站点真实数据并生成分析…
              </div>
            </div>
          )}
        </div>

        {/* Prompt Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void askQuestion(input);
          }}
          className="p-3.5 border-t border-[var(--bz-border)] bg-[var(--bz-surface)] flex items-center gap-2.5"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="向白泽提问：例如「为什么最近一周跳出率上升？」「哪个来源的转化最好？」"
            className="bz-input text-sm"
            disabled={asking}
          />
          <button
            type="submit"
            disabled={asking || !input.trim()}
            className="bz-btn-primary py-2.5 px-4 shrink-0"
          >
            <Send className="w-4 h-4" />
            发送
          </button>
        </form>
      </Card>

      {/* BYOK Model Config Modal */}
      <Modal open={configOpen} onClose={() => setConfigOpen(false)} title="配置白泽 AI 模型 (BYOK)">
        <form onSubmit={saveProviderConfig} className="space-y-4">
          <p className="text-xs text-[var(--bz-ink-2)] leading-relaxed">
            密钥使用本地 AES-256-GCM 加密存储，不会回显明文。兼容所有 OpenAI Chat Completions 规范的云端或本地模型服务。
          </p>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-[var(--bz-ink-2)]">选择服务商预设</span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Object.entries(presets).map(([key, info]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setFormProvider(key as AiProviderSettings['provider']);
                    if (info.baseUrl) setFormBaseUrl(info.baseUrl);
                    if (info.defaultModel) setFormModel(info.defaultModel);
                  }}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium text-left transition-all ${
                    formProvider === key
                      ? 'border-[var(--bz-accent)] bg-[var(--bz-accent-soft)] text-[var(--bz-accent)] font-semibold'
                      : 'border-[var(--bz-border)] text-[var(--bz-ink)] hover:bg-[var(--bz-surface-muted)]'
                  }`}
                >
                  {info.label}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--bz-ink-2)]">API Base URL</span>
            <input
              required
              type="url"
              value={formBaseUrl}
              onChange={(e) => setFormBaseUrl(e.target.value)}
              placeholder="https://api.deepseek.com/v1"
              className="bz-input font-mono text-xs"
            />
          </label>

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--bz-ink-2)]">模型名称</span>
            <input
              required
              value={formModel}
              onChange={(e) => setFormModel(e.target.value)}
              placeholder="deepseek-chat / gpt-4o-mini / qwen2.5:14b"
              className="bz-input font-mono text-xs"
            />
          </label>

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--bz-ink-2)] flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              API Key {settings?.maskedKey && <span className="font-normal text-[var(--bz-ink-3)]">（当前已存 {settings.maskedKey}，留空保持不变）</span>}
            </span>
            <input
              type="password"
              value={formApiKey}
              onChange={(e) => setFormApiKey(e.target.value)}
              placeholder={formProvider === 'ollama' ? '本地 Ollama 可留空' : 'sk-...'}
              className="bz-input font-mono text-xs"
              autoComplete="off"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setConfigOpen(false)} className="bz-btn-ghost">
              取消
            </button>
            <button type="submit" disabled={savingConfig} className="bz-btn-primary">
              {savingConfig ? '正在保存…' : '加密保存配置'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
