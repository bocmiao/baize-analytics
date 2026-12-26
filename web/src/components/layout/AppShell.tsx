import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  Filter,
  GitCompareArrows,
  Globe,
  Keyboard,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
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
  X,
} from 'lucide-react';
import { useApp, type DatePreset, type NavPage } from '@/context/AppContext';
import { Modal, ToastViewport } from '@/components/ui/Primitives';
import { CommandPalette } from '@/components/ui/CommandPalette';
import { PageInspectorDrawer } from '@/components/ui/PageInspectorDrawer';
import { channelLabel, countryLabel, deviceLabel } from '@/lib/format';

interface NavItem {
  id: NavPage;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  aiPill?: boolean;
}

const NAV_GROUPS: Array<{ titleKey: string; items: NavItem[] }> = [
  {
    titleKey: 'groupInsights',
    items: [
      { id: 'overview', labelKey: 'navOverview', icon: LayoutDashboard },
      { id: 'realtime', labelKey: 'navRealtime', icon: Activity },
      { id: 'traffic', labelKey: 'navTraffic', icon: BarChart3 },
    ],
  },
  {
    titleKey: 'groupAnalysis',
    items: [
      { id: 'acquisition', labelKey: 'navAcquisition', icon: Compass },
      { id: 'content', labelKey: 'navContent', icon: FileText },
      { id: 'audience', labelKey: 'navAudience', icon: Users },
      { id: 'behavior', labelKey: 'navBehavior', icon: Target },
    ],
  },
  {
    titleKey: 'groupIntelligence',
    items: [
      { id: 'seo', labelKey: 'navSeo', icon: SearchCheck },
      { id: 'ai', labelKey: 'navAi', icon: Sparkles, aiPill: true },
    ],
  },
];

const DATE_PRESETS: Array<{ id: Exclude<DatePreset, 'custom'>; labelKey: string }> = [
  { id: 'today', labelKey: 'today' },
  { id: 'yesterday', labelKey: 'yesterday' },
  { id: '7d', labelKey: 'last7d' },
  { id: '30d', labelKey: 'last30d' },
  { id: '90d', labelKey: 'last90d' },
];

const FILTER_LABELS_ZH: Record<string, string> = {
  path: '页面',
  channel: '渠道',
  referrer: '来源',
  country: '国家/地区',
  region: '省份',
  city: '城市',
  device: '设备',
  browser: '浏览器',
  os: '系统',
  utmSource: 'UTM 来源',
  utmCampaign: 'UTM 活动',
  utmMedium: 'UTM 媒介',
  eventName: '事件',
  visitorType: '访客类型',
};

const FILTER_LABELS_EN: Record<string, string> = {
  path: 'Page',
  channel: 'Channel',
  referrer: 'Referrer',
  country: 'Country',
  region: 'Region',
  city: 'City',
  device: 'Device',
  browser: 'Browser',
  os: 'OS',
  utmSource: 'UTM Source',
  utmCampaign: 'UTM Campaign',
  utmMedium: 'UTM Medium',
  eventName: 'Event',
  visitorType: 'Visitor',
};

const DATE_SCOPED_PAGES = new Set<NavPage>([
  'overview', 'traffic', 'acquisition', 'content', 'audience', 'behavior', 'ai',
]);

export function AppShell({
  children,
  onOpenAddSite,
}: {
  children: React.ReactNode;
  onOpenAddSite: () => void;
}) {
  const {
    theme,
    toggleTheme,
    lang,
    setLang,
    t,
    user,
    logout,
    sites,
    activeSite,
    setActiveSiteId,
    page,
    setPage,
    preset,
    from,
    to,
    applyPreset,
    setCustomRange,
    compare,
    setCompare,
    filters,
    removeFilter,
    clearFilters,
    inspectedPath,
    triggerRefresh,
    toasts,
    dismissToast,
  } = useApp();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [datePopOpen, setDatePopOpen] = useState(false);
  const [siteMenuOpen, setSiteMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [manualSpin, setManualSpin] = useState(false);
  const [customFrom, setCustomFrom] = useState(from);
  const [customTo, setCustomTo] = useState(to);

  // Debounced global in-flight fetch indicator (zero flicker on fast <110ms local SQLite hits)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onProgress = (e: Event) => {
      const active = (e as CustomEvent<{ active: number }>).detail?.active ?? 0;
      if (active > 0) {
        if (!timer) {
          timer = setTimeout(() => {
            setIsFetching(true);
            timer = null;
          }, 110);
        }
      } else {
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        setIsFetching(false);
      }
    };
    window.addEventListener('baize:fetch-progress', onProgress);
    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('baize:fetch-progress', onProgress);
    };
  }, []);

  const handleManualRefresh = () => {
    setManualSpin(true);
    triggerRefresh();
    setTimeout(() => setManualSpin(false), 520);
  };

  useEffect(() => {
    const keyPageMap: Record<string, NavPage> = {
      a: 'sites',
      '1': 'overview',
      '2': 'realtime',
      '3': 'traffic',
      '4': 'acquisition',
      '5': 'content',
      '6': 'audience',
      '7': 'behavior',
      '8': 'seo',
      '9': 'ai',
      '0': 'settings',
    };

    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isEditable =
        !target ||
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable;
      if (isEditable || e.metaKey || e.ctrlKey || e.altKey) return;

      // Avoid intercepting single-key shortcuts while any modal or slide-over drawer is open
      const anyOverlayOpen =
        cmdOpen ||
        shortcutsOpen ||
        Boolean(inspectedPath) ||
        datePopOpen ||
        siteMenuOpen ||
        Boolean(document.querySelector('.bz-modal-enter'));
      if (anyOverlayOpen) return;

      if (e.key === '/') {
        e.preventDefault();
        setCmdOpen(true);
      } else if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (keyPageMap[e.key.toLowerCase()]) {
        e.preventDefault();
        setPage(keyPageMap[e.key.toLowerCase()]);
      } else if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        applyPreset('today');
      } else if (e.key.toLowerCase() === 'w') {
        e.preventDefault();
        applyPreset('7d');
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        applyPreset('30d');
      } else if (e.key.toLowerCase() === 'c') {
        e.preventDefault();
        setCompare(!compare);
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        handleManualRefresh();
      } else if (e.key.toLowerCase() === 'd') {
        e.preventDefault();
        toggleTheme();
      } else if (e.key === 'Escape') {
        if (Object.keys(filters).length > 0) {
          e.preventDefault();
          clearFilters();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    cmdOpen,
    shortcutsOpen,
    inspectedPath,
    datePopOpen,
    siteMenuOpen,
    compare,
    filters,
    setPage,
    applyPreset,
    setCompare,
    toggleTheme,
    clearFilters,
    triggerRefresh,
  ]);

  const activeFilters = Object.entries(filters).filter(([, v]) => Boolean(v));
  const showDateBar = DATE_SCOPED_PAGES.has(page);

  const pageTitleMap: Record<NavPage, string> = {
    overview: t('navOverview'),
    realtime: t('navRealtime'),
    traffic: t('navTraffic'),
    acquisition: t('navAcquisition'),
    content: t('navContent'),
    audience: t('navAudience'),
    behavior: t('navBehavior'),
    seo: t('navSeo'),
    ai: t('navAi'),
    sites: t('navSites'),
    settings: t('navSettings'),
  };

  const formatFilterValue = (k: string, v: string) => {
    if (k === 'channel') return channelLabel(v, lang);
    if (k === 'device') return deviceLabel(v, lang);
    if (k === 'country') return countryLabel(v, lang);
    if (k === 'visitorType') {
      return lang === 'en'
        ? v === 'new' ? 'New' : 'Returning'
        : v === 'new' ? '新访客' : '回访老客';
    }
    return v;
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div className="flex items-center justify-between h-16 px-4 shrink-0 border-b border-[var(--bz-border)]">
        <a
          href="/"
          className="flex items-center gap-2.5 min-w-0 group"
          title={t('brandName')}
        >
          <img
            src="/brand/baize-head-96.png"
            alt="白泽"
            className="w-8 h-8 rounded-lg object-contain shrink-0 transition-transform group-hover:scale-105"
          />
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-[15px] font-bold tracking-tight text-[var(--bz-ink)] leading-none">
                {t('brandName')}
              </div>
              <div className="text-[10px] font-semibold tracking-widest text-[var(--bz-accent)] mt-1 leading-none">
                {t('brandTag')}
              </div>
            </div>
          )}
        </a>
        <button
          type="button"
          onClick={() => (mobileOpen ? setMobileOpen(false) : setCollapsed((c) => !c))}
          className="bz-btn-ghost p-1.5 hidden lg:inline-flex"
          aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="bz-btn-ghost p-1.5 lg:hidden"
          aria-label="关闭菜单"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Top Portfolio Matrix Entry + Site Switcher */}
      <div className="px-2.5 pt-2.5 pb-1 space-y-1.5">
        <button
          type="button"
          title={t('navSites')}
          onClick={() => {
            setPage('sites');
            setMobileOpen(false);
          }}
          className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] transition-all ${
            collapsed ? 'justify-center' : ''
          } ${
            page === 'sites'
              ? 'font-semibold text-[var(--bz-accent)] bg-[var(--bz-accent-soft)] ring-1 ring-[var(--bz-accent)]/30'
              : 'font-medium text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)] hover:bg-[var(--bz-surface-muted)]'
          }`}
        >
          <Layers className="w-[18px] h-[18px] shrink-0" />
          {!collapsed && (
            <>
              <span className="flex-1 text-left truncate">{t('navSites')}</span>
              <span className="text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md bg-[var(--bz-surface-muted)] text-[var(--bz-ink-2)]">
                {sites.length}
              </span>
            </>
          )}
        </button>
      </div>

      {/* Site Switcher */}
      {!collapsed && (
        <div className="px-3 pt-1 pb-2 relative">
          <button
            type="button"
            onClick={() => setSiteMenuOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 rounded-xl border border-[var(--bz-border-strong)] bg-[var(--bz-surface)] hover:bg-[var(--bz-surface-hover)] px-3 py-2 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 bg-gradient-to-br from-[#0b69ff] to-[#06b6d4] text-white">
                {(activeSite?.name || 'B').slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-[var(--bz-ink)] truncate">
                  {activeSite?.name || '选择站点'}
                </div>
                <div className="text-[11px] text-[var(--bz-ink-3)] truncate">
                  {activeSite?.domain || '暂未添加站点'}
                </div>
              </div>
            </div>
            <ChevronDown className="w-4 h-4 text-[var(--bz-ink-3)] shrink-0" />
          </button>

          {siteMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setSiteMenuOpen(false)} />
              <div
                className="bz-pop-enter absolute left-3 right-3 top-[calc(100%-2px)] z-40 bz-card p-1.5 max-h-72 overflow-y-auto"
                style={{ boxShadow: 'var(--bz-shadow-pop)' }}
              >
                {sites.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setActiveSiteId(s.id);
                      if (page === 'sites') setPage('overview');
                      setSiteMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors ${
                      s.id === activeSite?.id
                        ? 'bg-[var(--bz-accent-soft)] text-[var(--bz-accent)] font-semibold'
                        : 'text-[var(--bz-ink)] hover:bg-[var(--bz-surface-muted)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate">{s.name}</div>
                      <div className="text-[11px] text-[var(--bz-ink-3)] truncate">{s.domain}</div>
                    </div>
                    {s.activeVisitors > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--bz-teal)] shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--bz-teal)]" />
                        {s.activeVisitors}
                      </span>
                    )}
                  </button>
                ))}
                <div className="my-1 border-t border-[var(--bz-border)]" />
                <button
                  type="button"
                  onClick={() => {
                    setSiteMenuOpen(false);
                    onOpenAddSite();
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] font-medium text-[var(--bz-accent)] hover:bg-[var(--bz-accent-soft)]"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t('addSite')}</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* Navigation Clusters */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-2 space-y-5" aria-label="主导航">
        {NAV_GROUPS.map((group) => (
          <div key={group.titleKey}>
            {!collapsed && (
              <div className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--bz-ink-3)]">
                {t(group.titleKey)}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = page === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={t(item.labelKey)}
                    onClick={() => {
                      setPage(item.id);
                      setMobileOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] transition-all ${
                      collapsed ? 'justify-center' : ''
                    } ${
                      active
                        ? 'font-semibold text-[var(--bz-accent)] bg-[var(--bz-accent-soft)]'
                        : 'font-medium text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)] hover:bg-[var(--bz-surface-muted)]'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                    {!collapsed && (
                      <>
                        <span className="flex-1 text-left truncate">{t(item.labelKey)}</span>
                        {item.aiPill && (
                          <span
                            className="text-[10px] font-bold px-1.5 py-0.5 rounded-md"
                            style={{
                              background: 'linear-gradient(135deg, rgba(11,105,255,0.16), rgba(6,182,212,0.18))',
                              color: 'var(--bz-accent)',
                            }}
                          >
                            AI
                          </span>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Manage Footer */}
      <div className="p-2.5 border-t border-[var(--bz-border)] space-y-0.5 shrink-0">
        {[
          { id: 'settings' as NavPage, labelKey: 'navSettings', icon: Settings },
        ].map((item) => {
          const Icon = item.icon;
          const active = page === item.id;
          return (
            <button
              key={item.id}
              type="button"
              title={t(item.labelKey)}
              onClick={() => {
                setPage(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition-all ${
                collapsed ? 'justify-center' : ''
              } ${
                active
                  ? 'font-semibold text-[var(--bz-accent)] bg-[var(--bz-accent-soft)]'
                  : 'font-medium text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)] hover:bg-[var(--bz-surface-muted)]'
              }`}
            >
              <Icon className="w-[17px] h-[17px] shrink-0" />
              {!collapsed && <span className="flex-1 text-left">{t(item.labelKey)}</span>}
            </button>
          );
        })}

        {!collapsed && user && (
          <div className="mt-2 pt-2 border-t border-[var(--bz-border)] flex items-center justify-between gap-2 px-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--bz-ink)] truncate">{user.name}</div>
              <div className="text-[11px] text-[var(--bz-ink-3)] truncate">
                {user.name.toLowerCase() === user.email.toLowerCase()
                  ? user.isAdmin
                    ? lang === 'en'
                      ? 'Administrator'
                      : '系统管理员'
                    : user.email
                  : user.email}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="bz-btn-ghost p-1.5 text-[var(--bz-ink-3)] hover:text-[var(--bz-rose)]"
              title={t('signOut')}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bz-bg)] text-[var(--bz-ink)]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col fixed inset-y-0 left-0 z-30 bg-[var(--bz-surface)] border-r border-[var(--bz-border)] transition-all duration-200 ${
          collapsed ? 'w-[68px]' : 'w-[240px]'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs bz-backdrop-enter"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] bg-[var(--bz-surface)] h-full shadow-2xl bz-drawer-left-enter">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Non-blocking Top Loading Progress Bar */}
      {isFetching && <div className="bz-top-progress" aria-hidden="true" />}

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          collapsed ? 'lg:pl-[68px]' : 'lg:pl-[240px]'
        }`}
      >
        {/* Sticky Top Utility Bar */}
        <header className="sticky top-0 z-20 bz-glass border-b border-[var(--bz-border)]">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="bz-btn-ghost p-2 lg:hidden"
                aria-label="打开菜单"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h1 className="text-lg font-bold tracking-tight text-[var(--bz-ink)] truncate">
                {pageTitleMap[page]}
              </h1>
              {page !== 'sites' && activeSite?.config.isDemo && (
                <span className="hidden sm:inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold bg-[var(--bz-amber-soft)] text-[var(--bz-amber)]">
                  {lang === 'en' ? 'Demo' : '演示数据'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Global Date Controls */}
              {showDateBar && (
                <div className="flex items-center gap-1.5">
                  <div
                    className="hidden md:inline-flex items-center rounded-xl p-0.5 border border-[var(--bz-border)]"
                    style={{ background: 'var(--bz-surface-muted)' }}
                  >
                    {DATE_PRESETS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => applyPreset(item.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-all ${
                          preset === item.id
                            ? 'bg-[var(--bz-surface)] text-[var(--bz-ink)] shadow-xs font-semibold'
                            : 'text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)]'
                        }`}
                      >
                        {t(item.labelKey)}
                      </button>
                    ))}
                  </div>

                  {/* Custom Date Popover */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setCustomFrom(from);
                        setCustomTo(to);
                        setDatePopOpen((v) => !v);
                      }}
                      className="bz-btn-secondary px-2.5 py-1.5 text-xs tabular-nums"
                    >
                      <Calendar className="w-3.5 h-3.5 text-[var(--bz-ink-3)]" />
                      <span className="hidden sm:inline">
                        {from === to ? from : `${from.slice(5)} → ${to.slice(5)}`}
                      </span>
                    </button>
                    {datePopOpen && (
                      <>
                        <div className="fixed inset-0 z-30" onClick={() => setDatePopOpen(false)} />
                        <div
                          className="bz-pop-enter absolute right-0 top-[calc(100%+8px)] z-40 bz-card p-4 w-72 space-y-3"
                          style={{ boxShadow: 'var(--bz-shadow-pop)' }}
                        >
                          <div className="md:hidden flex flex-wrap gap-1">
                            {DATE_PRESETS.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  applyPreset(item.id);
                                  setDatePopOpen(false);
                                }}
                                className={`px-2.5 py-1 text-xs rounded-lg ${
                                  preset === item.id
                                    ? 'bg-[var(--bz-accent)] text-white'
                                    : 'bg-[var(--bz-surface-muted)] text-[var(--bz-ink-2)]'
                                }`}
                              >
                                {t(item.labelKey)}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <label className="text-xs text-[var(--bz-ink-2)] space-y-1">
                              <span>{lang === 'en' ? 'From' : '开始日期'}</span>
                              <input
                                type="date"
                                value={customFrom}
                                max={customTo}
                                onChange={(e) => setCustomFrom(e.target.value)}
                                className="bz-input py-1.5 text-xs"
                              />
                            </label>
                            <label className="text-xs text-[var(--bz-ink-2)] space-y-1">
                              <span>{lang === 'en' ? 'To' : '结束日期'}</span>
                              <input
                                type="date"
                                value={customTo}
                                min={customFrom}
                                onChange={(e) => setCustomTo(e.target.value)}
                                className="bz-input py-1.5 text-xs"
                              />
                            </label>
                          </div>
                          <label className="flex items-center justify-between text-xs text-[var(--bz-ink-2)] pt-1">
                            <span>{t('comparePrev')}</span>
                            <input
                              type="checkbox"
                              checked={compare}
                              onChange={(e) => setCompare(e.target.checked)}
                              className="accent-[var(--bz-accent)] w-4 h-4"
                            />
                          </label>
                          <div className="flex justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setDatePopOpen(false)}
                              className="bz-btn-ghost text-xs"
                            >
                              {lang === 'en' ? 'Cancel' : '取消'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (customFrom && customTo) setCustomRange(customFrom, customTo);
                                setDatePopOpen(false);
                              }}
                              className="bz-btn-primary py-1.5 px-3 text-xs"
                            >
                              {lang === 'en' ? 'Apply' : '应用区间'}
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Direct 1-Click Period Comparison Toggle Pill */}
                  <button
                    type="button"
                    onClick={() => setCompare(!compare)}
                    className={`hidden lg:inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-all ${
                      compare
                        ? 'border-[var(--bz-accent)]/40 bg-[var(--bz-accent-soft)] text-[var(--bz-accent)] font-semibold'
                        : 'border-[var(--bz-border-strong)] bg-[var(--bz-surface)] text-[var(--bz-ink-3)] hover:text-[var(--bz-ink)]'
                    }`}
                    title={lang === 'en' ? 'Toggle period-over-period comparison (C)' : '开启 / 关闭上一周期环比对照 (快捷键 C)'}
                  >
                    <GitCompareArrows className="w-3.5 h-3.5" />
                    <span>{lang === 'en' ? 'Compare' : '环比'}</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className="hidden xl:inline-flex items-center gap-2 rounded-xl border border-[var(--bz-border-strong)] bg-[var(--bz-surface)] hover:bg-[var(--bz-surface-muted)] px-2.5 py-1.5 text-xs text-[var(--bz-ink-3)] transition-colors"
                title={lang === 'en' ? 'Command Palette (Ctrl+K)' : '快捷命令面板 (Ctrl+K)'}
              >
                <Search className="w-3.5 h-3.5" />
                <span>{lang === 'en' ? 'Jump…' : '搜索 / 跳转'}</span>
                <kbd className="text-[10px] font-semibold px-1 py-0.2 rounded border border-[var(--bz-border-strong)]">
                  ⌘K
                </kbd>
              </button>

              <button
                type="button"
                onClick={handleManualRefresh}
                className="bz-btn-ghost p-2"
                title={`${t('refresh')} (R)`}
              >
                <RefreshCw
                  className={`w-4 h-4 transition-transform ${
                    isFetching || manualSpin ? 'animate-spin text-[var(--bz-accent)]' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                className="bz-btn-ghost p-2 hidden sm:inline-flex"
                title={lang === 'en' ? 'Keyboard Shortcuts (?)' : '键盘快捷键指南 (?)'}
                aria-label="快捷键指南"
              >
                <Keyboard className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
                className="bz-btn-ghost px-2 py-1.5 text-xs font-semibold"
                title="Switch Language"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{lang === 'zh' ? 'EN' : '中'}</span>
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                className="bz-btn-ghost p-2"
                title={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Active Interactive Cross-Filters Strip */}
          {activeFilters.length > 0 && showDateBar && (
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pb-2.5 flex items-center flex-wrap gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--bz-ink-3)]">
                <Filter className="w-3.5 h-3.5" />
                {lang === 'en' ? 'Filtered by:' : '交叉筛选:'}
              </span>
              {activeFilters.map(([key, val]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => removeFilter(key as keyof typeof filters)}
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors"
                  style={{ background: 'var(--bz-accent-soft)', color: 'var(--bz-accent)' }}
                >
                  <span>
                    {(lang === 'en' ? FILTER_LABELS_EN[key] : FILTER_LABELS_ZH[key]) ?? key}:{' '}
                    {formatFilterValue(key, String(val))}
                  </span>
                  <X className="w-3 h-3" />
                </button>
              ))}
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs text-[var(--bz-ink-3)] hover:text-[var(--bz-rose)] underline underline-offset-2 ml-1"
              >
                {t('clearFilters')}
              </button>
            </div>
          )}
        </header>

        {/* Main Page Container */}
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div key={`${activeSite?.id ?? 'none'}:${page}`} className="bz-page-enter">
            {children}
          </div>
        </main>
      </div>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onOpenAddSite={onOpenAddSite}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
      <PageInspectorDrawer />
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />

      {/* Keyboard Shortcuts Cheat-Sheet Modal */}
      <Modal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        title={lang === 'en' ? 'Keyboard Shortcuts' : '效率快捷键指南'}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4 text-xs">
          <p className="text-[var(--bz-ink-2)]">
            {lang === 'en'
              ? 'Navigate reports, switch timeframes, and slice metrics hands-free.'
              : '无需鼠标即可在各大报表、日期周期与交叉筛选之间秒级切换（在输入框外直接按键生效）。'}
          </p>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--bz-ink-3)]">
                {lang === 'en' ? 'Global & Actions' : '全局与高频操作'}
              </div>
              {[
                { keys: ['⌘K', '/'], label: lang === 'en' ? 'Command Palette' : '唤起命令搜索面板' },
                { keys: ['?'], label: lang === 'en' ? 'Shortcuts Guide' : '查看快捷键指南' },
                { keys: ['T', 'W', 'M'], label: lang === 'en' ? 'Today / 7d / 30d' : '切换 今天 / 7天 / 30天' },
                { keys: ['C'], label: lang === 'en' ? 'Toggle Compare' : '开关上一周期环比线' },
                { keys: ['R'], label: lang === 'en' ? 'Refresh Data' : '立即刷新当前报表' },
                { keys: ['D'], label: lang === 'en' ? 'Toggle Theme' : '切换浅色 / 深色主题' },
                { keys: ['ESC'], label: lang === 'en' ? 'Clear Filters' : '清空当前交叉筛选' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-2 py-1 border-b border-[var(--bz-border)] last:border-0">
                  <span className="text-[var(--bz-ink)]">{row.label}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    {row.keys.map((k) => (
                      <kbd
                        key={k}
                        className="px-1.5 py-0.5 rounded-md border border-[var(--bz-border-strong)] bg-[var(--bz-surface-hover)] font-mono text-[10.5px] font-semibold text-[var(--bz-ink-2)]"
                      >
                        {k}
                      </kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--bz-ink-3)]">
                {lang === 'en' ? 'Quick Navigation' : '报表数字直达'}
              </div>
              {[
                ['A', lang === 'en' ? 'Portfolio Summary' : '全站汇总看板'],
                ['1', lang === 'en' ? 'Overview' : '数据概览'],
                ['2', lang === 'en' ? 'Realtime' : '实时大屏'],
                ['3', lang === 'en' ? 'Traffic & Bots' : '流量与明细'],
                ['4', lang === 'en' ? 'Acquisition' : '来源与推广'],
                ['5', lang === 'en' ? 'Content & Vitals' : '内容与性能'],
                ['6', lang === 'en' ? 'Audience & Map' : '访客与地域'],
                ['7', lang === 'en' ? 'Funnels & Goals' : '转化与行为'],
                ['8', lang === 'en' ? 'SEO Audit' : 'SEO 体检'],
                ['9', lang === 'en' ? 'Baize AI' : '白泽 AI'],
                ['0', lang === 'en' ? 'Site Settings' : '站点设置'],
              ].map(([k, label]) => (
                <div key={k} className="flex items-center justify-between gap-2 py-0.5">
                  <span className="text-[var(--bz-ink-2)]">{label}</span>
                  <kbd className="px-1.5 py-0.5 rounded-md border border-[var(--bz-border-strong)] bg-[var(--bz-surface-hover)] font-mono text-[10.5px] font-semibold text-[var(--bz-ink-2)]">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
