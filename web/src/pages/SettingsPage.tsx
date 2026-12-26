import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  EyeOff,
  HardDriveDownload,
  KeyRound,
  Lock,
  Network,
  Plus,
  Send,
  Share2,
  Shield,
  Terminal,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { AlertRule, ApiTokenItem, ShareLink, StorageUsageResponse } from '@shared/types';
import { apiFetch, buildQuery } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import {
  Badge,
  Card,
  CardHeader,
  ChoiceCards,
  ConfirmModal,
  FormField,
  Select,
  SwitchCard,
} from '@/components/ui/Primitives';

type SettingsSection = 'general' | 'privacy' | 'shares' | 'team' | 'ops';
type FrameworkKey = 'html' | 'nextjs' | 'vue' | 'react' | 'cms';
type BadgeStyleKey = 'dark' | 'light' | 'live' | 'dual';

const RETENTION_PRESETS = [
  { days: 90, label: '90 天' },
  { days: 180, label: '180 天' },
  { days: 365, label: '1 年' },
  { days: 1095, label: '3 年' },
];

export function SettingsPage() {
  const { activeSite, from, to, user, publicUrl, settingsSection, refreshSites, setPage, notify } = useApp();
  const [section, setSection] = useState<SettingsSection>(settingsSection);

  useEffect(() => {
    setSection(settingsSection);
  }, [settingsSection]);

  // General & Snippet state
  const [framework, setFramework] = useState<FrameworkKey>('html');
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('');
  const [timezone, setTimezone] = useState('Asia/Shanghai');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');

  // Privacy & Filter state
  const [privacyMode, setPrivacyMode] = useState<'standard' | 'cookieless'>('standard');
  const [consentRequired, setConsentRequired] = useState(false);
  const [vitalsEnabled, setVitalsEnabled] = useState(true);
  const [retentionDays, setRetentionDays] = useState(365);
  const [excludedIps, setExcludedIps] = useState<string[]>([]);
  const [ipInput, setIpInput] = useState('');
  const [myIp, setMyIp] = useState('');
  const [includeBanner, setIncludeBanner] = useState(false);
  const [browserIgnored, setBrowserIgnored] = useState(false);

  const [verifyInfo, setVerifyInfo] = useState<{
    installed: boolean;
    totalEvents: number;
    eventsLast24h: number;
    lastEventAt: string | null;
  } | null>(null);
  const [pinging, setPinging] = useState(false);
  const [storageUsage, setStorageUsage] = useState<StorageUsageResponse | null>(null);
  const [copiedKey, setCopiedKey] = useState('');
  const [saving, setSaving] = useState(false);

  // Confirm modal state
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    action: () => void;
  } | null>(null);

  // Shares & Badges
  const [shares, setShares] = useState<ShareLink[]>([]);
  const [shareForm, setShareForm] = useState({ title: '', password: '', expiresInDays: '' });
  const [badgeStyle, setBadgeStyle] = useState<BadgeStyleKey>('dark');

  // Team & API Tokens
  const [tokens, setTokens] = useState<ApiTokenItem[]>([]);
  const [newTokenName, setNewTokenName] = useState('');
  const [revealedToken, setRevealedToken] = useState('');
  const [members, setMembers] = useState<Array<{ userId: string; email: string; name: string; role: string }>>([]);
  const [memberForm, setMemberForm] = useState({ email: '', name: '', password: '', role: 'viewer' });
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });

  // Alerts & Audit
  const [alerts, setAlerts] = useState<AlertRule[]>([]);
  const [alertForm, setAlertForm] = useState({
    name: '',
    metric: 'daily_high' as AlertRule['metric'],
    threshold: 30,
    webhookUrl: '',
  });
  const [auditLogs, setAuditLogs] = useState<Array<{ id: string; actorEmail: string; action: string; createdAt: string }>>([]);

  useEffect(() => {
    if (!activeSite) return;
    setName(activeSite.name);
    setDomain(activeSite.domain);
    setTimezone(activeSite.timezone);
    setTags(activeSite.tags);
    setPrivacyMode(activeSite.privacyMode);
    setConsentRequired(activeSite.config.consentRequired);
    setVitalsEnabled(activeSite.config.vitalsEnabled);
    setRetentionDays(activeSite.retentionDays);
    setExcludedIps(activeSite.config.excludedIps);

    try {
      setBrowserIgnored(
        localStorage.getItem('_baize_ignore') === '1' ||
          localStorage.getItem(`_baize_ignore_${activeSite.id}`) === '1',
      );
    } catch {}

    apiFetch<typeof verifyInfo>(`/api/sites/${activeSite.id}/verify`).then(setVerifyInfo).catch(() => {});
    apiFetch<{ ip: string }>(`/api/sites/${activeSite.id}/my-ip`).then((r) => setMyIp(r.ip)).catch(() => {});
  }, [activeSite]);

  useEffect(() => {
    if (!activeSite) return;
    if (section === 'privacy') {
      apiFetch<StorageUsageResponse>(`/api/sites/${activeSite.id}/privacy/usage`).then(setStorageUsage).catch(() => {});
    } else if (section === 'shares') {
      apiFetch<{ shares: ShareLink[] }>(`/api/sites/${activeSite.id}/shares`).then((r) => setShares(r.shares)).catch(() => {});
    } else if (section === 'team') {
      Promise.all([
        apiFetch<{ members: typeof members }>(`/api/sites/${activeSite.id}/members`),
        apiFetch<{ tokens: ApiTokenItem[] }>(`/api/sites/${activeSite.id}/tokens`),
      ])
        .then(([m, tk]) => {
          setMembers(m.members);
          setTokens(tk.tokens);
        })
        .catch(() => {});
    } else if (section === 'ops') {
      Promise.all([
        apiFetch<{ alerts: AlertRule[] }>(`/api/sites/${activeSite.id}/alerts`),
        apiFetch<{ logs: typeof auditLogs }>(`/api/sites/${activeSite.id}/audit`),
      ])
        .then(([a, l]) => {
          setAlerts(a.alerts);
          setAuditLogs(l.logs);
        })
        .catch(() => {});
    }
  }, [activeSite, section]);

  const origin = publicUrl || (typeof window !== 'undefined' ? window.location.origin : '');

  const isDirty = useMemo(() => {
    if (!activeSite) return false;
    return (
      name !== activeSite.name ||
      domain !== activeSite.domain ||
      timezone !== activeSite.timezone ||
      privacyMode !== activeSite.privacyMode ||
      Number(retentionDays) !== activeSite.retentionDays ||
      consentRequired !== activeSite.config.consentRequired ||
      vitalsEnabled !== activeSite.config.vitalsEnabled ||
      JSON.stringify(tags) !== JSON.stringify(activeSite.tags) ||
      JSON.stringify(excludedIps) !== JSON.stringify(activeSite.config.excludedIps)
    );
  }, [
    activeSite,
    name,
    domain,
    timezone,
    privacyMode,
    retentionDays,
    consentRequired,
    vitalsEnabled,
    tags,
    excludedIps,
  ]);

  const resetUnsavedChanges = () => {
    if (!activeSite) return;
    setName(activeSite.name);
    setDomain(activeSite.domain);
    setTimezone(activeSite.timezone);
    setTags(activeSite.tags);
    setPrivacyMode(activeSite.privacyMode);
    setConsentRequired(activeSite.config.consentRequired);
    setVitalsEnabled(activeSite.config.vitalsEnabled);
    setRetentionDays(activeSite.retentionDays);
    setExcludedIps(activeSite.config.excludedIps);
  };

  useEffect(() => {
    if (!isDirty) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveSettings();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDirty, name, domain, timezone, privacyMode, retentionDays, tags, consentRequired, vitalsEnabled, excludedIps]);

  const frameworkSnippet = useMemo(() => {
    if (!activeSite) return '';
    const attrs = [
      `src="${origin}/tracker.js"`,
      `data-site-id="${activeSite.id}"`,
      ...(privacyMode === 'cookieless' ? ['data-privacy-mode="cookieless"'] : []),
      ...(consentRequired ? ['data-consent-required="true"'] : []),
      ...(consentRequired && includeBanner ? ['data-consent-banner="true"'] : []),
    ];

    if (framework === 'nextjs') {
      return `// app/layout.tsx (Next.js App Router)\nimport Script from 'next/script';\n\nexport default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="zh-CN">\n      <head>\n        <Script strategy="afterInteractive" ${attrs.join(' ')} />\n      </head>\n      <body>{children}</body>\n    </html>\n  );\n}`;
    }
    if (framework === 'vue') {
      return `// nuxt.config.ts (Nuxt 3) 或 index.html (Vite + Vue)\nexport default defineNuxtConfig({\n  app: {\n    head: {\n      script: [\n        {\n          src: '${origin}/tracker.js',\n          defer: true,\n          'data-site-id': '${activeSite.id}',${privacyMode === 'cookieless' ? `\n          'data-privacy-mode': 'cookieless',` : ''}\n        },\n      ],\n    },\n  },\n});`;
    }
    if (framework === 'react') {
      return `// 自定义事件与转化追踪示例 (React / TypeScript)\n// 1. 在 index.html <head> 中放入通用 <script> 标签\n// 2. 在业务组件中按需上报自定义事件：\nwindow.baize?.track('signup_click', { plan: 'pro' });\nwindow.baize?.trackRevenue(99, 'CNY', 'order_2026');`;
    }
    if (framework === 'cms') {
      return `<!-- WordPress / Halo / Ghost / Hexo / Hugo -->\n<!-- 方式 1：安装仓库 plugins/wordpress 下的白泽官方插件 -->\n<!-- 方式 2：在主题设置 ->「自定义页头代码 / Head 注入」粘贴： -->\n<script defer ${attrs.join(' ')}></script>`;
    }
    return `<script defer ${attrs.join(' ')}></script>`;
  }, [activeSite, origin, privacyMode, consentRequired, includeBanner, framework]);

  if (!activeSite) return null;

  function copyText(key: string, text: string, msg = '已复制到剪贴板') {
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    notify(msg, 'success');
    setTimeout(() => setCopiedKey(''), 1800);
  }

  function toggleBrowserIgnore(next: boolean) {
    try {
      if (next) {
        localStorage.setItem(`_baize_ignore_${activeSite!.id}`, '1');
      } else {
        localStorage.removeItem('_baize_ignore');
        localStorage.removeItem(`_baize_ignore_${activeSite!.id}`);
      }
      setBrowserIgnored(next);
      notify(
        next ? '已开启本浏览器免统计：你在此浏览器的访问将自动忽略' : '已关闭本浏览器免统计',
        'success',
      );
    } catch {}
  }

  function addExcludedIp(ipToAdd: string) {
    const clean = ipToAdd.trim();
    if (!clean) return;
    if (excludedIps.includes(clean)) {
      notify('该 IP / 网段已在排除列表中', 'info');
      return;
    }
    setExcludedIps((prev) => [...prev, clean]);
    setIpInput('');
  }

  function addTag(raw: string) {
    const clean = raw.trim();
    if (!clean || tags.includes(clean) || tags.length >= 12) return;
    setTags((prev) => [...prev, clean]);
    setTagInput('');
  }

  async function saveSettings(e?: React.FormEvent) {
    e?.preventDefault();
    setSaving(true);
    try {
      await apiFetch(`/api/sites/${activeSite!.id}`, {
        method: 'PATCH',
        body: {
          name,
          domain,
          timezone,
          privacyMode,
          retentionDays: Number(retentionDays),
          tags,
          config: {
            consentRequired,
            vitalsEnabled,
            excludedIps,
          },
        },
      });
      await refreshSites();
      notify('站点配置已保存生效', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '保存失败', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleTestPing() {
    if (pinging) return;
    setPinging(true);
    try {
      await apiFetch(`/api/sites/${activeSite!.id}/test-ping`, { method: 'POST', body: {} });
      const latest = await apiFetch<typeof verifyInfo>(`/api/sites/${activeSite!.id}/verify`);
      setVerifyInfo(latest);
      notify('已成功发送 1 条测试访问，采集链路与实时推送正常！', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '联调发送失败', 'error');
    } finally {
      setPinging(false);
    }
  }

  async function executePurge(days: number) {
    const res = await apiFetch<{ deletedEvents: number; deletedBots: number }>(
      `/api/sites/${activeSite!.id}/privacy/purge`,
      { method: 'POST', body: { olderThanDays: days } },
    );
    notify(`清理完成：已移除 ${res.deletedEvents} 条事件与 ${res.deletedBots} 条爬虫日志`, 'info');
    apiFetch<StorageUsageResponse>(`/api/sites/${activeSite!.id}/privacy/usage`).then(setStorageUsage).catch(() => {});
  }

  async function executeDeleteSite() {
    await apiFetch(`/api/sites/${activeSite!.id}`, { method: 'DELETE' });
    await refreshSites();
    setPage('sites');
    notify('站点及历史数据已彻底删除', 'info');
  }

  async function createShare(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/api/sites/${activeSite!.id}/shares`, {
        method: 'POST',
        body: {
          title: shareForm.title || undefined,
          password: shareForm.password || undefined,
          expiresInDays: shareForm.expiresInDays ? Number(shareForm.expiresInDays) : null,
        },
      });
      setShareForm({ title: '', password: '', expiresInDays: '' });
      const res = await apiFetch<{ shares: ShareLink[] }>(`/api/sites/${activeSite!.id}/shares`);
      setShares(res.shares);
      notify('公开只读分享链接已创建', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '创建失败', 'error');
    }
  }

  async function createToken(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiFetch<{ token: string }>(`/api/sites/${activeSite!.id}/tokens`, {
        method: 'POST',
        body: { name: newTokenName, scopes: ['read'] },
      });
      setRevealedToken(res.token);
      setNewTokenName('');
      const list = await apiFetch<{ tokens: ApiTokenItem[] }>(`/api/sites/${activeSite!.id}/tokens`);
      setTokens(list.tokens);
      notify('API 密钥已生成，请复制保存', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '生成失败', 'error');
    }
  }

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/api/sites/${activeSite!.id}/members`, {
        method: 'POST',
        body: {
          email: memberForm.email,
          name: memberForm.name || undefined,
          password: memberForm.password || undefined,
          role: memberForm.role,
        },
      });
      setMemberForm({ email: '', name: '', password: '', role: 'viewer' });
      const m = await apiFetch<{ members: typeof members }>(`/api/sites/${activeSite!.id}/members`);
      setMembers(m.members);
      notify('团队成员权限已更新', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '操作失败', 'error');
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/change-password', { method: 'POST', body: pwdForm });
      setPwdForm({ currentPassword: '', newPassword: '' });
      notify('登录密码已更新', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '修改密码失败', 'error');
    }
  }

  async function createAlert(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/api/sites/${activeSite!.id}/alerts`, {
        method: 'POST',
        body: { ...alertForm, threshold: Number(alertForm.threshold) },
      });
      setAlertForm({ name: '', metric: 'daily_high', threshold: 30, webhookUrl: '' });
      const a = await apiFetch<{ alerts: AlertRule[] }>(`/api/sites/${activeSite!.id}/alerts`);
      setAlerts(a.alerts);
      notify('通知规则已创建', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '创建失败', 'error');
    }
  }

  async function handleTestAlert(alertId: string) {
    const res = await apiFetch<{ delivered: boolean; status: number; error?: string }>(
      `/api/sites/${activeSite!.id}/alerts/${alertId}/test`,
      { method: 'POST', body: {} },
    );
    if (res.delivered) {
      notify(`Webhook 测试消息已送达 (HTTP ${res.status})`, 'success');
    } else {
      notify(`推送失败：${res.error || `HTTP ${res.status}`}`, 'error');
    }
  }

  const badgeUrl = `${origin}/api/public/badge/${activeSite.id}.svg${badgeStyle === 'dark' ? '' : `?style=${badgeStyle}`}`;

  const navSections: Array<{ id: SettingsSection; title: string; subtitle: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'general', title: '接入与站点信息', subtitle: '多框架代码、免统计与域名', icon: Code2 },
    { id: 'privacy', title: '隐私与流量过滤', subtitle: '无 Cookie、IP 排除与存储', icon: Shield },
    { id: 'shares', title: '公开分享与徽章', subtitle: '只读看板与 4 款博客徽章', icon: Share2 },
    { id: 'team', title: '团队与开放 API', subtitle: '成员角色与 Bearer 接口', icon: KeyRound },
    { id: 'ops', title: '通知、备份与安全', subtitle: 'IM 推送、热备份与密码', icon: Bell },
  ];

  return (
    <div className="max-w-5xl mx-auto">
      <div className="grid md:grid-cols-12 gap-6 items-start">
        {/* Focused Left Settings Rail */}
        <nav className="md:col-span-3 space-y-1.5 md:sticky md:top-24" aria-label="设置分组">
          {navSections.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-start gap-3 rounded-xl px-3.5 py-2.5 text-left transition-all ${
                  active
                    ? 'bg-[var(--bz-surface)] border border-[var(--bz-border-strong)] shadow-xs text-[var(--bz-accent)]'
                    : 'text-[var(--bz-ink-2)] hover:bg-[var(--bz-surface-muted)] hover:text-[var(--bz-ink)] border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold leading-tight truncate">{item.title}</div>
                  <div className="text-[11px] text-[var(--bz-ink-3)] mt-0.5 truncate">{item.subtitle}</div>
                </div>
              </button>
            );
          })}

          {verifyInfo && (
            <div className="mt-4 rounded-xl border border-[var(--bz-border)] bg-[var(--bz-surface)] p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--bz-ink)]">
                <span className={verifyInfo.installed ? 'bz-live-dot' : 'w-2 h-2 rounded-full bg-amber-500'} />
                <span>{verifyInfo.installed ? '数据采集运行正常' : '等待首次数据接入'}</span>
              </div>
              <div className="text-[11px] text-[var(--bz-ink-3)] tabular-nums">
                累计已接收 {verifyInfo.totalEvents.toLocaleString()} 条有效事件
              </div>
            </div>
          )}
        </nav>

        {/* Focused Right Settings Content */}
        <div key={section} className="md:col-span-9 space-y-5 bz-tab-enter pb-16">
          {/* ==================== 1. GENERAL & INTEGRATION ==================== */}
          {section === 'general' && (
            <>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-[15.5px] font-semibold text-[var(--bz-ink)]">多框架追踪代码接入</h2>
                    <p className="text-xs text-[var(--bz-ink-2)] mt-0.5">
                      脚本仅 3.8 KB gzipped，异步加载不阻塞首屏，自动兼容 SPA 路由切换。
                    </p>
                  </div>
                  {verifyInfo && (
                    <Badge tone={verifyInfo.installed ? 'teal' : 'amber'}>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {verifyInfo.installed ? `近 24h 收到 ${verifyInfo.eventsLast24h.toLocaleString()} 事件` : '等待首次上报'}
                    </Badge>
                  )}
                </div>

                <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2 bg-slate-900/95 border-b border-slate-800 overflow-x-auto">
                    <div role="tablist" className="flex items-center gap-1 shrink-0">
                      {(
                        [
                          { value: 'html', label: 'HTML' },
                          { value: 'nextjs', label: 'Next.js' },
                          { value: 'vue', label: 'Vue / Nuxt' },
                          { value: 'react', label: '自定义事件' },
                          { value: 'cms', label: 'WordPress / Halo' },
                        ] as Array<{ value: FrameworkKey; label: string }>
                      ).map((opt) => {
                        const active = framework === opt.value;
                        return (
                          <button
                            key={opt.value}
                            role="tab"
                            type="button"
                            aria-selected={active}
                            onClick={() => setFramework(opt.value)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                              active
                                ? 'bg-sky-500/18 text-sky-300 border border-sky-400/30 font-semibold'
                                : 'text-slate-400 hover:text-slate-200 border border-transparent'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => copyText('snippet', frameworkSnippet, '追踪代码已复制到剪贴板')}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white hover:bg-slate-800 shrink-0 transition-colors"
                    >
                      {copiedKey === 'snippet' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      {copiedKey === 'snippet' ? '已复制' : '复制'}
                    </button>
                  </div>

                  <pre className="p-4 font-mono text-xs text-sky-300 leading-relaxed overflow-x-auto">
                    {frameworkSnippet}
                  </pre>
                </div>

                <div className="flex flex-wrap items-center gap-2 mt-4">
                  <button
                    type="button"
                    onClick={() => copyText('snippet', frameworkSnippet, '追踪代码已复制到剪贴板')}
                    className="bz-btn-primary text-xs py-2"
                  >
                    {copiedKey === 'snippet' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'snippet' ? '已复制' : '复制接入代码'}
                  </button>
                  <button
                    type="button"
                    disabled={pinging}
                    onClick={() => void handleTestPing()}
                    className="bz-btn-secondary text-xs py-2"
                  >
                    <Zap className="w-3.5 h-3.5 text-[var(--bz-teal)]" />
                    {pinging ? '正在发送测试…' : '发送测试访问'}
                  </button>
                </div>
              </Card>

              {/* Browser Self-Exclusion Switch */}
              <SwitchCard
                title="在此浏览器忽略我自己的访问（站长免统计）"
                description="开启后将在当前浏览器写入 _baize_ignore 本地标记；即使家庭宽带或手机热点 IP 每天变化，你调试自己的网站也不会污染统计数据。"
                checked={browserIgnored}
                onChange={toggleBrowserIgnore}
                badge={<Badge tone="accent"><EyeOff className="w-3 h-3" /> 站长常用</Badge>}
              />

              {/* Site Basic Metadata */}
              <Card>
                <CardHeader title="站点基础信息" subtitle="修改显示名称、绑定主域名、统计时区与分组标签" />
                <form onSubmit={saveSettings} className="space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <FormField label="站点名称">
                      <input required value={name} onChange={(e) => setName(e.target.value)} className="bz-input" />
                    </FormField>
                    <FormField label="主域名">
                      <input required value={domain} onChange={(e) => setDomain(e.target.value)} className="bz-input font-mono" />
                    </FormField>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <FormField label="统计时区" hint="决定「今天 / 昨天」的自然日切分点与小时趋势轴。">
                      <Select
                        value={timezone}
                        onChange={setTimezone}
                        ariaLabel="统计时区"
                        options={[
                          { value: 'Asia/Shanghai', label: 'Asia/Shanghai (北京时间 UTC+8)' },
                          { value: 'Asia/Hong_Kong', label: 'Asia/Hong_Kong (中国香港)' },
                          { value: 'Asia/Tokyo', label: 'Asia/Tokyo (东京 UTC+9)' },
                          { value: 'Asia/Singapore', label: 'Asia/Singapore (新加坡 UTC+8)' },
                          { value: 'UTC', label: 'UTC (协调世界时)' },
                          { value: 'Europe/London', label: 'Europe/London (伦敦)' },
                          { value: 'America/Los_Angeles', label: 'America/Los_Angeles (美西)' },
                          { value: 'America/New_York', label: 'America/New_York (美东)' },
                        ]}
                      />
                    </FormField>

                    <FormField label="站点分组标签" hint="按回车或点添加，方便多站点归类筛选。">
                      <div className="flex gap-2">
                        <input
                          value={tagInput}
                          onChange={(e) => setTagInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addTag(tagInput);
                            }
                          }}
                          placeholder="输入标签，如 个人博客"
                          className="bz-input"
                        />
                        <button
                          type="button"
                          onClick={() => addTag(tagInput)}
                          className="bz-btn-secondary shrink-0 text-xs"
                        >
                          添加
                        </button>
                      </div>
                      {tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {tags.map((tag) => (
                            <span
                              key={tag}
                              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium bg-[var(--bz-surface-muted)] text-[var(--bz-ink)]"
                            >
                              {tag}
                              <button
                                type="button"
                                onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                                className="text-[var(--bz-ink-3)] hover:text-[var(--bz-rose)]"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </FormField>
                  </div>

                  <div className="flex justify-end pt-2 border-t border-[var(--bz-border)]">
                    <button type="submit" disabled={saving} className="bz-btn-primary text-xs py-2 px-5">
                      {saving ? '保存中…' : '保存站点信息'}
                    </button>
                  </div>
                </form>
              </Card>

              {/* Danger Zone */}
              <Card className="border-[var(--bz-rose)]/25">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--bz-rose)]">危险操作 · 删除站点</h3>
                    <p className="text-xs text-[var(--bz-ink-2)] mt-0.5">
                      永久移除「{activeSite.name}」及其所有历史访问、漏斗、SEO 报告与分享链接，删除前建议先导出备份。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        title: `确认删除站点「${activeSite.name}」？`,
                        description: `将永久删除域名 ${activeSite.domain} 下的全部统计事件与配置记录，该操作不可恢复。`,
                        confirmLabel: '确认永久删除',
                        action: () => void executeDeleteSite(),
                      })
                    }
                    className="bz-btn-secondary text-xs text-[var(--bz-rose)] border-[var(--bz-rose)]/35 hover:bg-[var(--bz-rose-soft)] shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    删除此站点
                  </button>
                </div>
              </Card>
            </>
          )}

          {/* ==================== 2. PRIVACY, IP FILTER & STORAGE ==================== */}
          {section === 'privacy' && (
            <>
              <Card className="space-y-5">
                <CardHeader
                  title="访客身份识别与合规策略"
                  subtitle="所有原始 IP 在入库前均经过站点独立密钥单向哈希并截断为 /24 脱敏网段"
                  icon={<Shield className="w-4 h-4" />}
                  className="mb-1"
                />

                <FormField label="访客去重模式">
                  <ChoiceCards
                    value={privacyMode}
                    onChange={setPrivacyMode}
                    options={[
                      {
                        value: 'standard',
                        title: '标准隐私模式',
                        badge: '推荐',
                        description: '使用第一方本地随机匿名 ID，绝不跨站追踪个人身份，完整支持多日留存热力矩阵与多步转化漏斗。',
                      },
                      {
                        value: 'cookieless',
                        title: '严格无 Cookie 模式',
                        badge: 'GDPR 免弹窗',
                        description: '不在访客设备读写任何 Cookie 或 LocalStorage，仅基于当日动态盐值做日内去重，极致轻量合规。',
                      },
                    ]}
                  />
                </FormField>

                <div className="space-y-3">
                  <SwitchCard
                    title="采集前要求访客明确授权同意"
                    description="开启后追踪脚本在获得授权前保持静默；可在复制代码时勾选「附带内置轻量同意横幅」或对接自有合规弹窗。"
                    checked={consentRequired}
                    onChange={setConsentRequired}
                  />
                  {consentRequired && (
                    <div className="pl-4">
                      <SwitchCard
                        title="在接入代码中启用白泽内置同意横幅"
                        description="自动在页面右下角展示极简无干扰的隐私授权提示条，无需自行编写前端弹窗。"
                        checked={includeBanner}
                        onChange={setIncludeBanner}
                      />
                    </div>
                  )}
                  <SwitchCard
                    title="自动采集 Core Web Vitals 真实性能指标"
                    description="通过浏览器原生 PerformanceObserver 采集 LCP、INP、CLS、TTFB 与 FCP 分位数，零额外性能开销。"
                    checked={vitalsEnabled}
                    onChange={setVitalsEnabled}
                  />
                </div>
              </Card>

              {/* Interactive IP & CIDR Exclusion Pool */}
              <Card className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[var(--bz-ink)] flex items-center gap-2">
                      <Network className="w-4 h-4 text-[var(--bz-accent)]" />
                      IP 与 CIDR 网段排除列表
                    </h3>
                    <p className="text-xs text-[var(--bz-ink-2)] mt-0.5">
                      来自以下 IP 或网段的请求将在采集入口直接静默丢弃（返回 204），不计入任何指标。
                    </p>
                  </div>
                  {myIp && (
                    <button
                      type="button"
                      onClick={() => addExcludedIp(myIp)}
                      className="bz-btn-secondary text-xs py-1.5 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 text-[var(--bz-accent)]" />
                      排除我当前 IP ({myIp})
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={ipInput}
                    onChange={(e) => setIpInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addExcludedIp(ipInput);
                      }
                    }}
                    placeholder="输入单 IP（如 203.0.113.8）或 CIDR 网段（如 192.168.1.0/24）"
                    className="bz-input font-mono text-xs flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => addExcludedIp(ipInput)}
                    className="bz-btn-secondary text-xs shrink-0"
                  >
                    添加排除规则
                  </button>
                </div>

                {/* Quick Private Network Presets */}
                <div className="flex items-center flex-wrap gap-1.5 text-xs">
                  <span className="text-[var(--bz-ink-3)]">常用快捷添加：</span>
                  {[
                    ['本机 127.0.0.1', '127.0.0.1'],
                    ['局域网 192.168.0.0/16', '192.168.0.0/16'],
                    ['内网 10.0.0.0/8', '10.0.0.0/8'],
                  ].map(([label, cidr]) => (
                    <button
                      key={cidr}
                      type="button"
                      onClick={() => addExcludedIp(cidr)}
                      className="rounded-lg border border-[var(--bz-border)] px-2 py-0.5 text-[11px] text-[var(--bz-ink-2)] hover:border-[var(--bz-accent)] hover:text-[var(--bz-accent)] transition-colors"
                    >
                      + {label}
                    </button>
                  ))}
                </div>

                {/* Active Excluded IP Chips */}
                {excludedIps.length > 0 ? (
                  <div className="rounded-xl border border-[var(--bz-border)] bg-[var(--bz-surface-hover)] p-3 flex flex-wrap gap-2">
                    {excludedIps.map((rule) => (
                      <span
                        key={rule}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--bz-border-strong)] bg-[var(--bz-surface)] px-2.5 py-1 font-mono text-xs text-[var(--bz-ink)]"
                      >
                        {rule}
                        <button
                          type="button"
                          onClick={() => setExcludedIps((prev) => prev.filter((item) => item !== rule))}
                          className="text-[var(--bz-ink-3)] hover:text-[var(--bz-rose)]"
                          aria-label={`移除 ${rule}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[var(--bz-border-strong)] py-4 text-center text-xs text-[var(--bz-ink-3)]">
                    当前未设置任何 IP 排除规则
                  </div>
                )}
              </Card>

              {/* Compact Storage Telemetry & Data Lifecycle Card */}
              <Card className="space-y-5">
                <CardHeader
                  title="数据保留期限与存储空间"
                  subtitle="本地 SQLite WAL 单文件引擎，透明掌握磁盘占用"
                  icon={<Database className="w-4 h-4" />}
                  className="mb-1"
                />

                {storageUsage && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                    <div className="rounded-xl p-3 border border-[var(--bz-border)] bg-[var(--bz-surface-hover)]">
                      <div className="text-[var(--bz-ink-3)]">站点事件记录</div>
                      <div className="text-lg font-bold text-[var(--bz-ink)] mt-0.5">
                        {storageUsage.totalEvents.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-xl p-3 border border-[var(--bz-border)] bg-[var(--bz-surface-hover)]">
                      <div className="text-[var(--bz-ink-3)]">数据库文件体积</div>
                      <div className="text-lg font-bold text-[var(--bz-ink)] mt-0.5">
                        {(storageUsage.dbSizeBytes / 1024 / 1024).toFixed(2)} MB
                      </div>
                    </div>
                    <div className="rounded-xl p-3 border border-[var(--bz-border)] bg-[var(--bz-surface-hover)]">
                      <div className="text-[var(--bz-ink-3)]">已拦截爬虫日志</div>
                      <div className="text-lg font-bold text-[var(--bz-ink)] mt-0.5">
                        {storageUsage.totalBotHits.toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-xl p-3 border border-[var(--bz-border)] bg-[var(--bz-surface-hover)]">
                      <div className="text-[var(--bz-ink-3)]">最早事件日期</div>
                      <div className="text-sm font-bold text-[var(--bz-ink)] mt-1">
                        {storageUsage.oldestEventAt
                          ? new Date(storageUsage.oldestEventAt).toLocaleDateString('zh-CN')
                          : '—'}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid sm:grid-cols-12 gap-4 items-end">
                  <div className="sm:col-span-8">
                    <FormField label="明细数据保留时长" hint="可点击常用周期快捷填入，或输入 7–3650 天之间的任意天数。">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex rounded-xl p-0.5 bg-[var(--bz-surface-muted)] border border-[var(--bz-border)]">
                          {RETENTION_PRESETS.map((p) => (
                            <button
                              key={p.days}
                              type="button"
                              onClick={() => setRetentionDays(p.days)}
                              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                                retentionDays === p.days
                                  ? 'bg-[var(--bz-surface)] text-[var(--bz-accent)] font-semibold shadow-xs'
                                  : 'text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)]'
                              }`}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={7}
                            max={3650}
                            value={retentionDays}
                            onChange={(e) => setRetentionDays(Number(e.target.value))}
                            className="bz-input w-24 tabular-nums text-xs"
                          />
                          <span className="text-xs text-[var(--bz-ink-3)]">天</span>
                        </div>
                      </div>
                    </FormField>
                  </div>

                  <div className="sm:col-span-4 flex sm:justify-end">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void saveSettings()}
                      className="bz-btn-primary text-xs py-2.5 px-5 w-full sm:w-auto"
                    >
                      {saving ? '保存中…' : '保存全部隐私设置'}
                    </button>
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--bz-border)] flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[var(--bz-ink-2)]">
                    需要立即释放空间？可按上方保留天数清理过期明细或重置当前站点数据：
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          title: `清理超过 ${retentionDays} 天的历史数据`,
                          description: `将删除「${activeSite.name}」在 ${retentionDays} 天以前的旧访问明细与爬虫记录，近期数据不受影响。`,
                          confirmLabel: '确认清理过期数据',
                          action: () => void executePurge(retentionDays),
                        })
                      }
                      className="bz-btn-secondary text-xs py-1.5"
                    >
                      清理超期数据
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmState({
                          title: `清空「${activeSite.name}」全部历史记录？`,
                          description: '此操作将删除该站点目前已采集的所有访问事件与爬虫日志（站点配置、目标与漏斗定义保留），操作不可撤销。',
                          confirmLabel: '确认清空全部数据',
                          action: () => void executePurge(0),
                        })
                      }
                      className="bz-btn-ghost text-xs py-1.5 text-[var(--bz-rose)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> 清空全部历史
                    </button>
                  </div>
                </div>
              </Card>
            </>
          )}

          {/* ==================== 3. SHARES & 4-STYLE BADGES ==================== */}
          {section === 'shares' && (
            <>
              <Card className="space-y-4">
                <CardHeader
                  title="可嵌入博客 / GitHub 实时统计徽章 (SVG)"
                  subtitle="无需 JS 脚本，直接以图片形式嵌入个人博客页脚、关于页面或开源仓库 README"
                />

                <ChoiceCards
                  columns="grid-cols-2 sm:grid-cols-4"
                  value={badgeStyle}
                  onChange={setBadgeStyle}
                  options={[
                    { value: 'dark', title: '深海墨蓝', description: '经典高对比度双色徽章' },
                    { value: 'light', title: '青瓷亮白', description: '适合浅色简约博客页脚' },
                    { value: 'live', title: '实时在线', description: '展示当前活跃在线人数' },
                    { value: 'dual', title: 'PV + UV', description: '同时呈现总浏览与访客数' },
                  ]}
                />

                <div className="rounded-xl border border-[var(--bz-border)] p-6 flex items-center justify-center bg-[var(--bz-surface-hover)]">
                  <img key={badgeUrl} src={badgeUrl} alt="白泽统计实时徽章" className="h-7" />
                </div>

                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-[var(--bz-border)] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--bz-ink-2)]">Markdown (GitHub / 文档)</span>
                      <button
                        type="button"
                        onClick={() => copyText('md-badge', `![白泽统计](${badgeUrl})`, 'Markdown 徽章代码已复制')}
                        className="text-[var(--bz-accent)] font-semibold hover:underline"
                      >
                        {copiedKey === 'md-badge' ? '已复制' : '复制'}
                      </button>
                    </div>
                    <div className="font-mono text-[11px] text-[var(--bz-ink-3)] truncate">
                      {`![白泽统计](${badgeUrl})`}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--bz-border)] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--bz-ink-2)]">HTML (博客页脚)</span>
                      <button
                        type="button"
                        onClick={() =>
                          copyText('html-badge', `<img src="${badgeUrl}" alt="白泽统计" />`, 'HTML 徽章代码已复制')
                        }
                        className="text-[var(--bz-accent)] font-semibold hover:underline"
                      >
                        {copiedKey === 'html-badge' ? '已复制' : '复制'}
                      </button>
                    </div>
                    <div className="font-mono text-[11px] text-[var(--bz-ink-3)] truncate">
                      {`<img src="${badgeUrl}" alt="白泽统计" />`}
                    </div>
                  </div>
                </div>
              </Card>

              <Card className="space-y-4">
                <CardHeader
                  title="公开只读看板链接"
                  subtitle="无需登录账号即可向客户、赞助商或读者透明展示站点流量，支持设置密码与过期天数"
                  icon={<Share2 className="w-4 h-4" />}
                  className="mb-1"
                />

                <form onSubmit={createShare} className="grid sm:grid-cols-12 gap-3 items-end">
                  <FormField label="分享看板标题" className="sm:col-span-4">
                    <input
                      value={shareForm.title}
                      onChange={(e) => setShareForm({ ...shareForm, title: e.target.value })}
                      placeholder={`${activeSite.name} 公开报表`}
                      className="bz-input text-xs"
                    />
                  </FormField>
                  <FormField label="访问密码（可选）" className="sm:col-span-3">
                    <input
                      type="password"
                      value={shareForm.password}
                      onChange={(e) => setShareForm({ ...shareForm, password: e.target.value })}
                      placeholder="留空则公开可读"
                      className="bz-input text-xs"
                    />
                  </FormField>
                  <FormField label="有效期" className="sm:col-span-3">
                    <Select
                      size="sm"
                      value={shareForm.expiresInDays}
                      onChange={(v) => setShareForm({ ...shareForm, expiresInDays: v })}
                      ariaLabel="有效期"
                      options={[
                        { value: '', label: '永久有效' },
                        { value: '7', label: '7 天内有效' },
                        { value: '30', label: '30 天内有效' },
                        { value: '90', label: '90 天内有效' },
                      ]}
                    />
                  </FormField>
                  <div className="sm:col-span-2">
                    <button type="submit" className="bz-btn-primary text-xs py-2.5 w-full">
                      <Plus className="w-3.5 h-3.5" /> 创建
                    </button>
                  </div>
                </form>

                {shares.length > 0 ? (
                  <div className="space-y-2.5 pt-2">
                    {shares.map((s) => {
                      const url = `${origin}/share/${s.token}`;
                      return (
                        <div
                          key={s.id}
                          className="rounded-xl border border-[var(--bz-border)] bg-[var(--bz-surface-hover)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[var(--bz-ink)] flex items-center gap-2 flex-wrap">
                              <span>{s.title}</span>
                              {s.hasPassword ? <Badge tone="amber">密码保护</Badge> : <Badge tone="teal">公开链接</Badge>}
                              {s.expiresAt && (
                                <Badge tone="neutral">
                                  到期 {new Date(s.expiresAt).toLocaleDateString('zh-CN')}
                                </Badge>
                              )}
                            </div>
                            <div className="font-mono text-[11px] text-[var(--bz-ink-3)] truncate mt-1">
                              {url}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => copyText(s.id, url, '分享链接已复制')}
                              className="bz-btn-secondary py-1.5 px-3 text-xs"
                            >
                              {copiedKey === s.id ? '已复制' : '复制链接'}
                            </button>
                            <a
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="bz-btn-secondary py-1.5 px-2.5 text-xs"
                              title="新窗口打开"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={async () => {
                                await apiFetch(`/api/sites/${activeSite.id}/shares/${s.id}`, { method: 'DELETE' });
                                setShares((prev) => prev.filter((item) => item.id !== s.id));
                                notify('分享链接已吊销', 'info');
                              }}
                              className="bz-btn-ghost p-1.5 text-[var(--bz-rose)]"
                              title="吊销"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-[var(--bz-border-strong)] py-6 text-center text-xs text-[var(--bz-ink-3)]">
                    暂未创建公开分享链接
                  </div>
                )}
              </Card>
            </>
          )}

          {/* ==================== 4. TEAM & DEVELOPER API ==================== */}
          {section === 'team' && (
            <>
              <Card className="space-y-4">
                <CardHeader
                  title="开放数据 API 密钥 (Bearer Token)"
                  subtitle="供个人博客首页、组件小挂件、Raycast 插件或内部 BI 脚本安全拉取站点统计"
                  icon={<KeyRound className="w-4 h-4" />}
                  className="mb-1"
                />

                <form onSubmit={createToken} className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    required
                    value={newTokenName}
                    onChange={(e) => setNewTokenName(e.target.value)}
                    placeholder="输入密钥备注（例如：博客文章阅读数接口 / Raycast 小组件）"
                    className="bz-input text-xs flex-1"
                  />
                  <button type="submit" className="bz-btn-primary text-xs py-2 px-4 shrink-0">
                    <Plus className="w-3.5 h-3.5" /> 生成只读密钥
                  </button>
                </form>

                {revealedToken && (
                  <div className="rounded-xl p-3.5 border border-[var(--bz-teal)] bg-[var(--bz-teal-soft)] text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--bz-teal)]">新密钥已生成（仅展示一次，请立即复制保存）：</span>
                      <button
                        type="button"
                        onClick={() => copyText('api-token', revealedToken, 'API 密钥已复制')}
                        className="bz-btn-secondary py-1 px-2.5 text-xs"
                      >
                        复制密钥
                      </button>
                    </div>
                    <div className="font-mono break-all text-[var(--bz-ink)] bg-[var(--bz-surface)] px-3 py-2 rounded-lg">
                      {revealedToken}
                    </div>
                  </div>
                )}

                {tokens.length > 0 && (
                  <div className="divide-y divide-[var(--bz-border)] border border-[var(--bz-border)] rounded-xl px-3.5">
                    {tokens.map((tk) => (
                      <div key={tk.id} className="flex items-center justify-between text-xs py-2.5">
                        <div>
                          <span className="font-semibold text-[var(--bz-ink)]">{tk.name}</span>
                          <span className="ml-2.5 font-mono text-[11px] text-[var(--bz-ink-3)]">
                            {tk.prefix}••••••••
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/sites/${activeSite.id}/tokens/${tk.id}`, { method: 'DELETE' });
                            setTokens((prev) => prev.filter((item) => item.id !== tk.id));
                            notify('API 密钥已吊销', 'info');
                          }}
                          className="bz-btn-ghost p-1.5 text-[var(--bz-rose)]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Developer API Quickstart */}
                <div className="rounded-xl border border-[var(--bz-border)] bg-[var(--bz-surface-hover)] p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--bz-ink)]">
                    <Terminal className="w-3.5 h-3.5 text-[var(--bz-accent)]" />
                    API 调用示例（读取当前站点概览与实时在线）
                  </div>
                  <pre className="rounded-lg bg-slate-950 text-sky-300 p-3 font-mono text-[11px] overflow-x-auto">
                    {`curl -H "Authorization: Bearer ${revealedToken || 'bzk_your_api_token'}" \\\n  "${origin}/api/sites/${activeSite.id}/analytics/overview?from=${from}&to=${to}"`}
                  </pre>
                </div>
              </Card>

              <Card className="space-y-4">
                <CardHeader
                  title="团队成员与协作权限"
                  subtitle="按站点精细分配管理员、分析师与只读查看者角色"
                  icon={<Users className="w-4 h-4" />}
                  className="mb-1"
                />

                <form onSubmit={addMember} className="grid sm:grid-cols-2 gap-3">
                  <FormField label="成员账号 / 邮箱">
                    <input
                      required
                      type="text"
                      value={memberForm.email}
                      onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
                      placeholder="username 或 teammate@example.com"
                      className="bz-input text-xs"
                    />
                  </FormField>
                  <FormField label="站点角色">
                    <Select
                      size="sm"
                      value={memberForm.role}
                      onChange={(v) => setMemberForm({ ...memberForm, role: v })}
                      ariaLabel="站点角色"
                      options={[
                        { value: 'viewer', label: '只读查看者 (Viewer)' },
                        { value: 'analyst', label: '数据分析师 (Analyst · 可配目标/漏斗)' },
                        { value: 'admin', label: '站点管理员 (Admin)' },
                      ]}
                    />
                  </FormField>
                  <FormField label="成员姓名（新账号选填）">
                    <input
                      value={memberForm.name}
                      onChange={(e) => setMemberForm({ ...memberForm, name: e.target.value })}
                      placeholder="显示昵称"
                      className="bz-input text-xs"
                    />
                  </FormField>
                  <FormField label="初始密码（若该邮箱尚未注册则必填）">
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={memberForm.password}
                        onChange={(e) => setMemberForm({ ...memberForm, password: e.target.value })}
                        placeholder="至少 8 位"
                        className="bz-input text-xs flex-1"
                      />
                      <button type="submit" className="bz-btn-primary text-xs px-4 shrink-0">
                        保存成员
                      </button>
                    </div>
                  </FormField>
                </form>

                <div className="divide-y divide-[var(--bz-border)] border border-[var(--bz-border)] rounded-xl px-3.5">
                  {members.map((m) => (
                    <div key={m.userId} className="flex items-center justify-between text-xs py-2.5">
                      <div>
                        <span className="font-semibold text-[var(--bz-ink)]">{m.name}</span>
                        <span className="ml-2 text-[var(--bz-ink-3)]">{m.email}</span>
                      </div>
                      <Badge tone="accent">{m.role}</Badge>
                    </div>
                  ))}
                </div>
              </Card>
            </>
          )}

          {/* ==================== 5. NOTIFICATIONS, BACKUP & SECURITY ==================== */}
          {section === 'ops' && (
            <>
              {/* One-Click Hot Database Backup & Raw Export */}
              <Card className="space-y-4">
                <CardHeader
                  title="一键热备份与数据导出"
                  subtitle="解决自托管最担心的迁移与丢数据问题：无需停机即可下载一致性单文件 SQLite 快照"
                  icon={<HardDriveDownload className="w-4 h-4" />}
                  className="mb-1"
                />

                <div className="grid sm:grid-cols-3 gap-3">
                  {user?.isAdmin && (
                    <a
                      href="/api/admin/backup"
                      className="rounded-xl border border-[var(--bz-accent)]/40 bg-[var(--bz-accent-soft)]/35 hover:bg-[var(--bz-accent-soft)] p-3.5 flex flex-col justify-between gap-2 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[var(--bz-accent)]">全库热备份 (.db)</span>
                        <HardDriveDownload className="w-4 h-4 text-[var(--bz-accent)]" />
                      </div>
                      <p className="text-[11.5px] text-[var(--bz-ink-2)] leading-relaxed">
                        基于 SQLite VACUUM INTO 生成完整单文件备份，拷贝即可恢复整套实例。
                      </p>
                    </a>
                  )}

                  <a
                    href={`/api/sites/${activeSite.id}/export${buildQuery({ from, to, format: 'csv' })}`}
                    className="rounded-xl border border-[var(--bz-border)] hover:bg-[var(--bz-surface-hover)] p-3.5 flex flex-col justify-between gap-2 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--bz-ink)]">导出区间明细 (CSV)</span>
                      <Download className="w-4 h-4 text-[var(--bz-ink-3)]" />
                    </div>
                    <p className="text-[11.5px] text-[var(--bz-ink-2)] leading-relaxed">
                      导出 {from} 至 {to} 的访问明细表，可直接用 Excel 打开分析。
                    </p>
                  </a>

                  <a
                    href={`/api/sites/${activeSite.id}/export${buildQuery({ from, to, format: 'json' })}`}
                    className="rounded-xl border border-[var(--bz-border)] hover:bg-[var(--bz-surface-hover)] p-3.5 flex flex-col justify-between gap-2 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--bz-ink)]">导出区间数据 (JSON)</span>
                      <Download className="w-4 h-4 text-[var(--bz-ink-3)]" />
                    </div>
                    <p className="text-[11.5px] text-[var(--bz-ink-2)] leading-relaxed">
                      导出结构化 JSON 原始事件，便于导入自定义数仓或离线归档。
                    </p>
                  </a>
                </div>
              </Card>

              {/* IM & Webhook Notifications */}
              <Card className="space-y-4">
                <CardHeader
                  title="站长消息推送与异常告警"
                  subtitle="支持飞书、企业微信、钉钉机器人、Bark 或任意 Webhook，第一时间获知流量新高或异常"
                  icon={<Bell className="w-4 h-4" />}
                  className="mb-1"
                />

                <form onSubmit={createAlert} className="grid sm:grid-cols-12 gap-3 items-end">
                  <FormField label="规则名称" className="sm:col-span-3">
                    <input
                      required
                      value={alertForm.name}
                      onChange={(e) => setAlertForm({ ...alertForm, name: e.target.value })}
                      placeholder="如：飞书流量破峰提醒"
                      className="bz-input text-xs"
                    />
                  </FormField>
                  <FormField label="触发场景" className="sm:col-span-4">
                    <Select
                      size="sm"
                      value={alertForm.metric}
                      onChange={(v) => setAlertForm({ ...alertForm, metric: v })}
                      ariaLabel="触发场景"
                      options={[
                        { value: 'daily_high', label: '🎉 今日流量创近 30 天新高' },
                        { value: 'daily_digest', label: '📊 每日流量早报汇总' },
                        { value: 'pv_spike', label: '🚀 小时浏览量激增 (%)' },
                        { value: 'pv_drop', label: '📉 小时浏览量骤降 (%)' },
                        { value: 'bounce_high', label: '⚠️ 跳出率超过阈值 (%)' },
                        { value: 'downtime_zero', label: '🔌 连续无访问掉线预警 (分钟)' },
                      ]}
                    />
                  </FormField>
                  <FormField label="阈值" className="sm:col-span-2">
                    <input
                      type="number"
                      required
                      value={alertForm.threshold}
                      onChange={(e) => setAlertForm({ ...alertForm, threshold: Number(e.target.value) })}
                      className="bz-input text-xs tabular-nums"
                    />
                  </FormField>
                  <div className="sm:col-span-3">
                    <button type="submit" className="bz-btn-primary text-xs py-2.5 w-full">
                      <Plus className="w-3.5 h-3.5" /> 添加推送规则
                    </button>
                  </div>
                  <FormField label="Webhook 推送地址" className="sm:col-span-12">
                    <input
                      required
                      type="url"
                      value={alertForm.webhookUrl}
                      onChange={(e) => setAlertForm({ ...alertForm, webhookUrl: e.target.value })}
                      placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/... 或企业微信 / 钉钉 / Bark URL"
                      className="bz-input font-mono text-xs"
                    />
                  </FormField>
                </form>

                {alerts.length > 0 && (
                  <div className="divide-y divide-[var(--bz-border)] border border-[var(--bz-border)] rounded-xl px-3.5">
                    {alerts.map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-3 text-xs py-2.5">
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--bz-ink)]">{a.name}</div>
                          <div className="text-[11px] text-[var(--bz-ink-3)] font-mono truncate max-w-md">
                            {a.webhookUrl}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleTestAlert(a.id)}
                            className="bz-btn-secondary py-1 px-2.5 text-xs"
                          >
                            <Send className="w-3 h-3" /> 测试推送
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiFetch(`/api/sites/${activeSite.id}/alerts/${a.id}`, { method: 'DELETE' });
                              setAlerts((prev) => prev.filter((item) => item.id !== a.id));
                            }}
                            className="bz-btn-ghost p-1.5 text-[var(--bz-rose)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              {/* Password Security */}
              <Card className="space-y-4">
                <CardHeader title="账号登录密码修改" icon={<Lock className="w-4 h-4" />} className="mb-1" />
                <form onSubmit={handleChangePassword} className="grid sm:grid-cols-12 gap-3 items-end">
                  <FormField label="当前密码" className="sm:col-span-4">
                    <input
                      required
                      type="password"
                      value={pwdForm.currentPassword}
                      onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                      className="bz-input text-xs"
                      autoComplete="current-password"
                    />
                  </FormField>
                  <FormField label="新密码（至少 8 位）" className="sm:col-span-5">
                    <input
                      required
                      type="password"
                      minLength={8}
                      value={pwdForm.newPassword}
                      onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                      className="bz-input text-xs"
                      autoComplete="new-password"
                    />
                  </FormField>
                  <div className="sm:col-span-3">
                    <button type="submit" className="bz-btn-primary text-xs py-2.5 w-full">
                      更新密码
                    </button>
                  </div>
                </form>
              </Card>

              {/* Recent Audit Log */}
              <Card>
                <CardHeader title="近期安全与操作日志" />
                <div className="divide-y divide-[var(--bz-border)] text-xs">
                  {auditLogs.slice(0, 12).map((log) => (
                    <div key={log.id} className="flex items-center justify-between py-2">
                      <div className="flex items-center gap-2.5">
                        <Badge tone="neutral">{log.action}</Badge>
                        <span className="text-[var(--bz-ink-2)]">{log.actorEmail}</span>
                      </div>
                      <span className="text-[var(--bz-ink-3)] tabular-nums">
                        {new Date(log.createdAt).toLocaleString('zh-CN')}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </>
          )}
        </div>
      </div>

      {/* Floating Unsaved Changes Action Bar */}
      {isDirty && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[min(560px,calc(100vw-2rem))]">
          <div
            className="bz-float-enter bz-card px-4 py-3 flex items-center justify-between gap-3 border-[var(--bz-accent)]/45"
            style={{
              boxShadow: 'var(--bz-shadow-pop)',
              background: 'color-mix(in srgb, var(--bz-surface) 94%, var(--bz-accent-soft))',
            }}
          >
            <div className="flex items-center gap-2 min-w-0 text-xs">
              <span className="w-2 h-2 rounded-full bg-[var(--bz-accent)] shrink-0 animate-pulse" />
              <span className="font-semibold text-[var(--bz-ink)] truncate">
                你有未保存的站点设置更改
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={resetUnsavedChanges}
                className="bz-btn-ghost py-1.5 px-2.5 text-xs"
              >
                还原修改
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveSettings()}
                className="bz-btn-primary py-1.5 px-3.5 text-xs"
              >
                {saving ? '保存中…' : '立即保存 (⌘S)'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={() => confirmState?.action()}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel}
      />
    </div>
  );
}
