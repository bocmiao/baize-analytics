import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Calendar,
  Compass,
  FileText,
  GitCompareArrows,
  Globe,
  Keyboard,
  Layers,
  LayoutDashboard,
  Moon,
  Plus,
  RefreshCw,
  Search,
  SearchCheck,
  Settings,
  Sparkles,
  Sun,
  Target,
  Users,
} from 'lucide-react';
import { useApp, type NavPage } from '@/context/AppContext';
import { SiteFaviconBadge } from '@/components/ui/BrandIcons';

interface CommandAction {
  id: string;
  group: string;
  label: string;
  keywords: string;
  shortcut?: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onOpenAddSite,
  onOpenShortcuts,
}: {
  open: boolean;
  onClose: () => void;
  onOpenAddSite: () => void;
  onOpenShortcuts?: () => void;
}) {
  const {
    lang,
    setLang,
    theme,
    toggleTheme,
    sites,
    activeSite,
    setActiveSiteId,
    setPage,
    applyPreset,
    compare,
    setCompare,
    triggerRefresh,
  } = useApp();
  const en = lang === 'en';
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const actions = useMemo<CommandAction[]>(() => {
    const navItems: Array<{ id: NavPage; zh: string; en: string; kw: string; key?: string; icon: React.ReactNode }> = [
      { id: 'overview', zh: '数据概览', en: 'Overview Dashboard', kw: 'overview gailan home', key: '1', icon: <LayoutDashboard className="w-4 h-4" /> },
      { id: 'realtime', zh: '实时大屏', en: 'Realtime Pulse', kw: 'realtime live shishi', key: '2', icon: <Activity className="w-4 h-4" /> },
      { id: 'traffic', zh: '流量与明细 / 爬虫日志', en: 'Traffic & Bots', kw: 'traffic visits bots liuliang pachong', key: '3', icon: <BarChart3 className="w-4 h-4" /> },
      { id: 'acquisition', zh: '来源与 UTM 推广', en: 'Acquisition & UTM', kw: 'sources utm campaign laiyuan tuiguang qr', key: '4', icon: <Compass className="w-4 h-4" /> },
      { id: 'content', zh: '内容页面与 Web Vitals', en: 'Content & Web Vitals', kw: 'pages vitals 404 download neirong xingneng scroll', key: '5', icon: <FileText className="w-4 h-4" /> },
      { id: 'audience', zh: '访客地域地图与设备', en: 'Audience & Geo Map', kw: 'geo map devices browser fangke diyu ditu', key: '6', icon: <Users className="w-4 h-4" /> },
      { id: 'behavior', zh: '转化漏斗、留存与路径', en: 'Funnels, Goals & Retention', kw: 'funnel goal retention event loudou liucun', key: '7', icon: <Target className="w-4 h-4" /> },
      { id: 'seo', zh: 'SEO 健康体检', en: 'SEO Health Audit', kw: 'seo audit scan tijian', key: '8', icon: <SearchCheck className="w-4 h-4" /> },
      { id: 'ai', zh: '白泽 AI 数据分析师', en: 'Baize AI Analyst', kw: 'ai copilot byok chat baize', key: '9', icon: <Sparkles className="w-4 h-4" /> },
      { id: 'sites', zh: '全站汇总看板（多站点今日/昨日/本月对比）', en: 'Portfolio Summary (All Sites)', kw: 'sites portfolio huizong zongji zhandian', key: 'A', icon: <Layers className="w-4 h-4" /> },
      { id: 'settings', zh: '站点设置与追踪代码', en: 'Site Settings & Snippet', kw: 'settings snippet privacy share token backup shezhi', key: '0', icon: <Settings className="w-4 h-4" /> },
    ];

    const list: CommandAction[] = navItems.map((n) => ({
      id: `nav:${n.id}`,
      group: en ? 'Navigation' : '快速跳转',
      label: en ? n.en : n.zh,
      keywords: `${n.zh} ${n.en} ${n.kw}`.toLowerCase(),
      shortcut: n.key,
      icon: n.icon,
      run: () => setPage(n.id),
    }));

    for (const s of sites) {
      if (s.id === activeSite?.id) continue;
      list.push({
        id: `site:${s.id}`,
        group: en ? 'Switch Site' : '切换站点',
        label: `${s.name} (${s.domain})`,
        keywords: `site switch ${s.name} ${s.domain}`.toLowerCase(),
        icon: <SiteFaviconBadge domain={s.domain} name={s.name} size={16} />,
        run: () => setActiveSiteId(s.id),
      });
    }

    const ranges: Array<{ id: 'today' | 'yesterday' | '7d' | '30d' | '90d'; zh: string; en: string; key?: string }> = [
      { id: 'today', zh: '时间范围：今天', en: 'Date range: Today', key: 'T' },
      { id: 'yesterday', zh: '时间范围：昨天', en: 'Date range: Yesterday' },
      { id: '7d', zh: '时间范围：近 7 天', en: 'Date range: Last 7 days', key: 'W' },
      { id: '30d', zh: '时间范围：近 30 天', en: 'Date range: Last 30 days', key: 'M' },
      { id: '90d', zh: '时间范围：近 90 天', en: 'Date range: Last 90 days' },
    ];
    for (const r of ranges) {
      list.push({
        id: `range:${r.id}`,
        group: en ? 'Timeframe' : '切换周期',
        label: en ? r.en : r.zh,
        keywords: `date range time ${r.zh} ${r.en} ${r.id}`.toLowerCase(),
        shortcut: r.key,
        icon: <Calendar className="w-4 h-4" />,
        run: () => applyPreset(r.id),
      });
    }

    list.push(
      {
        id: 'act:compare',
        group: en ? 'Actions' : '快捷操作',
        label: compare
          ? en
            ? 'Disable Period Comparison'
            : '关闭上一周期环比对照线'
          : en
            ? 'Enable Period Comparison'
            : '开启上一周期环比对照线',
        keywords: 'compare period huanbi duizhao',
        shortcut: 'C',
        icon: <GitCompareArrows className="w-4 h-4" />,
        run: () => setCompare(!compare),
      },
      {
        id: 'act:theme',
        group: en ? 'Actions' : '快捷操作',
        label:
          theme === 'dark'
            ? en
              ? 'Switch to Light Mode'
              : '切换至精工白昼模式 (Light)'
            : en
              ? 'Switch to Dark Mode'
              : '切换至石墨暗夜模式 (Dark)',
        keywords: 'theme dark light mode zhuti shense qianse',
        shortcut: 'D',
        icon: theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />,
        run: toggleTheme,
      },
      {
        id: 'act:lang',
        group: en ? 'Actions' : '快捷操作',
        label: en ? 'Switch Language to 中文' : '切换界面语言为 English',
        keywords: 'language english chinese yuyan zhongwen',
        icon: <Globe className="w-4 h-4" />,
        run: () => setLang(lang === 'zh' ? 'en' : 'zh'),
      },
      {
        id: 'act:add-site',
        group: en ? 'Actions' : '快捷操作',
        label: en ? 'Add New Site' : '添加新站点',
        keywords: 'add new site create tianjia zhandian',
        icon: <Plus className="w-4 h-4" />,
        run: onOpenAddSite,
      },
      {
        id: 'act:refresh',
        group: en ? 'Actions' : '快捷操作',
        label: en ? 'Refresh Dashboard Data' : '立即刷新当前报表',
        keywords: 'refresh reload shuaxin',
        shortcut: 'R',
        icon: <RefreshCw className="w-4 h-4" />,
        run: triggerRefresh,
      },
    );

    if (onOpenShortcuts) {
      list.push({
        id: 'act:shortcuts',
        group: en ? 'Actions' : '快捷操作',
        label: en ? 'View Keyboard Shortcuts' : '查看全部键盘快捷键指南',
        keywords: 'keyboard shortcuts help kuaijiejian',
        shortcut: '?',
        icon: <Keyboard className="w-4 h-4" />,
        run: onOpenShortcuts,
      });
    }

    return list;
  }, [
    en,
    sites,
    activeSite,
    theme,
    lang,
    compare,
    setPage,
    setActiveSiteId,
    applyPreset,
    setCompare,
    toggleTheme,
    setLang,
    onOpenAddSite,
    onOpenShortcuts,
    triggerRefresh,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((a) => a.label.toLowerCase().includes(q) || a.keywords.includes(q));
  }, [actions, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[activeIdx]?.scrollIntoView({ block: 'nearest' });
  }, [activeIdx, open]);

  if (!open) return null;

  const execute = (item: CommandAction | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-slate-950/50 backdrop-blur-xs bz-backdrop-enter"
      onClick={onClose}
    >
      <div
        className="bz-card bz-modal-enter w-full max-w-lg overflow-hidden"
        style={{ boxShadow: 'var(--bz-shadow-pop)' }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIdx((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            execute(filtered[activeIdx]);
          }
        }}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--bz-border)]">
          <Search className="w-4 h-4 text-[var(--bz-ink-3)] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={en ? 'Jump to report, site, timeframe, or action…' : '输入关键词跳转报表、切换站点、日期或执行操作…'}
            className="w-full bg-transparent text-sm text-[var(--bz-ink)] placeholder:text-[var(--bz-ink-3)] focus:outline-none"
          />
          <kbd className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md border border-[var(--bz-border-strong)] text-[var(--bz-ink-3)] shrink-0">
            ESC
          </kbd>
        </div>

        <div className="max-h-[56vh] overflow-y-auto p-2">
          {filtered.length ? (
            filtered.map((item, idx) => {
              const showGroup = idx === 0 || filtered[idx - 1].group !== item.group;
              const selected = idx === activeIdx;
              return (
                <React.Fragment key={item.id}>
                  {showGroup && (
                    <div className="px-2.5 pt-2 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--bz-ink-3)]">
                      {item.group}
                    </div>
                  )}
                  <button
                    key={item.id}
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => execute(item)}
                    className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-[13px] transition-colors ${
                      selected
                        ? 'bg-[var(--bz-accent-soft)] text-[var(--bz-accent)] font-semibold'
                        : 'text-[var(--bz-ink)] hover:bg-[var(--bz-surface-muted)]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="shrink-0 opacity-85">{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </div>
                    {item.shortcut && (
                      <kbd className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded border border-[var(--bz-border-strong)] text-[var(--bz-ink-3)] shrink-0">
                        {item.shortcut}
                      </kbd>
                    )}
                  </button>
                </React.Fragment>
              );
            })
          ) : (
            <div className="py-10 text-center text-xs text-[var(--bz-ink-3)]">
              {en ? 'No matching commands' : '未找到匹配的报表或操作'}
            </div>
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--bz-border)] bg-[var(--bz-surface-hover)] flex items-center justify-between text-[11px] text-[var(--bz-ink-3)]">
          <span>{en ? '↑↓ Navigate · ↵ Run · ESC Close' : '↑↓ 移动选择 · ↵ 立即执行 · ESC 关闭'}</span>
          <span>{en ? 'Press ? for shortcuts' : '按 ? 查看全部快捷键'}</span>
        </div>
      </div>
    </div>
  );
}
