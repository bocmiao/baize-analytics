import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Calendar,
  ChevronDown,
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
  PanelLeftClose,
  PanelLeftOpen,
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
import { BaizeLogoMark, SiteFaviconBadge } from '@/components/ui/BrandIcons';
import { CommandPalette } from '@/components/ui/CommandPalette';
import { PageInspectorDrawer } from '@/components/ui/PageInspectorDrawer';
import { channelLabel, countryLabel, deviceLabel } from '@/lib/format';

interface NavItem {
  id: NavPage;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  aiPill?: boolean;
  liveCount?: boolean;
}

const PRIMARY_NAV: NavItem[] = [
  { id: 'overview', labelKey: 'navOverview', icon: LayoutDashboard },
  { id: 'realtime', labelKey: 'navRealtime', icon: Activity, liveCount: true },
  { id: 'traffic', labelKey: 'navTraffic', icon: BarChart3 },
];

const DIMENSION_NAV: NavItem[] = [
  { id: 'acquisition', labelKey: 'navAcquisition', icon: Compass },
  { id: 'content', labelKey: 'navContent', icon: FileText },
  { id: 'audience', labelKey: 'navAudience', icon: Users },
  { id: 'behavior', labelKey: 'navBehavior', icon: Target },
];

const INTEL_NAV: NavItem[] = [
  { id: 'seo', labelKey: 'navSeo', icon: SearchCheck },
  { id: 'ai', labelKey: 'navAi', icon: Sparkles, aiPill: true },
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
  visitorType: '访客',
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
    setTimeout(() => setManualSpin(false), 500);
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

  const navItemClass = (active: boolean) =>
    `w-full flex items-center gap-2.5 rounded-[7px] px-2.5 py-[6.5px] text-[13px] transition-all ${
      collapsed ? 'justify-center px-0' : ''
    } ${
      active
        ? 'font-semibold text-[var(--bz-ink)] bg-[var(--bz-canvas)] shadow-[0_1px_2px_rgba(0,0,0,0.06)] ring-1 ring-[var(--bz-border)] dark:bg-[var(--bz-surface-hover)] dark:ring-white/10'
        : 'font-medium text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)] hover:bg-black/[0.035] dark:hover:bg-white/[0.04]'
    }`;

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const active = page === item.id;
    const liveVisitors = activeSite?.activeVisitors ?? 0;
    return (
      <button
        key={item.id}
        type="button"
        title={t(item.labelKey)}
        onClick={() => {
          setPage(item.id);
          setMobileOpen(false);
        }}
        className={navItemClass(active)}
      >
        <Icon
          className={`w-[15.5px] h-[15.5px] shrink-0 ${
            active ? 'text-[var(--bz-ink)]' : 'text-[var(--bz-ink-3)]'
          }`}
        />
        {!collapsed && (
          <>
            <span className="flex-1 text-left truncate">{t(item.labelKey)}</span>
            {item.liveCount && liveVisitors > 0 && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tabular-nums text-[var(--bz-teal)]">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--bz-teal)]" />
                {liveVisitors}
              </span>
            )}
            {item.aiPill && (
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[4px] border border-[var(--bz-border)] bg-[var(--bz-canvas)] text-[var(--bz-ink-2)] leading-none">
                AI
              </span>
            )}
          </>
        )}
      </button>
    );
  };

  const sidebarContent = (
    <div className="flex flex-col h-full select-none">
      {/* Brand Row */}
      <div className="flex items-center justify-between h-12 px-3 shrink-0">
        <a
          href="/"
          className="flex items-center gap-2 min-w-0 group"
          title={t('brandName')}
        >
          <BaizeLogoMark size={22} />
          {!collapsed && (
            <span className="text-[13.5px] font-semibold tracking-tight text-[var(--bz-ink)] truncate">
              {t('brandName')}
            </span>
          )}
        </a>
        <div className="flex items-center gap-1">
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="hidden lg:inline-flex items-center gap-1 rounded-[6px] border border-[var(--bz-border)] bg-[var(--bz-canvas)] hover:bg-[var(--bz-surface-hover)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--bz-ink-3)] transition-colors"
              title={lang === 'en' ? 'Command Palette (Ctrl+K)' : '快捷命令面板 (Ctrl+K)'}
            >
              <Search className="w-2.5 h-2.5" />
              <span>⌘K</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => (mobileOpen ? setMobileOpen(false) : setCollapsed((c) => !c))}
            className="bz-btn-ghost p-1 hidden lg:inline-flex text-[var(--bz-ink-3)]"
            aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-3.5 h-3.5" />
            ) : (
              <PanelLeftClose className="w-3.5 h-3.5" />
            )}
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
      </div>

      {/* Site Switcher Dropdown */}
      {!collapsed ? (
        <div className="px-2.5 pb-2 relative">
          <button
            type="button"
            onClick={() => setSiteMenuOpen((v) => !v)}
            className="w-full flex items-center justify-between gap-2 rounded-[8px] border border-[var(--bz-border)] bg-[var(--bz-canvas)] hover:border-[var(--bz-border-strong)] px-2.5 py-1.5 text-left transition-all shadow-2xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <SiteFaviconBadge
                domain={activeSite?.domain}
                name={activeSite?.name}
                size={20}
              />
              <div className="min-w-0">
                <div className="text-[12.5px] font-semibold text-[var(--bz-ink)] truncate leading-tight">
                  {activeSite?.domain || activeSite?.name || '选择站点'}
                </div>
                {activeSite?.domain && activeSite.name && activeSite.name !== activeSite.domain && (
                  <div className="text-[10.5px] text-[var(--bz-ink-3)] truncate leading-tight mt-0.5">
                    {activeSite.name}
                  </div>
                )}
              </div>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-[var(--bz-ink-3)] shrink-0" />
          </button>

          {siteMenuOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setSiteMenuOpen(false)} />
              <div
                className="bz-pop-enter absolute left-2.5 right-2.5 top-[calc(100%-2px)] z-40 bz-card p-1 max-h-72 overflow-y-auto"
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
                    className={`w-full flex items-center justify-between gap-2 rounded-[6px] px-2 py-1.5 text-left text-[12.5px] transition-colors ${
                      s.id === activeSite?.id
                        ? 'bg-[var(--bz-surface-muted)] text-[var(--bz-ink)] font-semibold'
                        : 'text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)] hover:bg-[var(--bz-surface-muted)]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <SiteFaviconBadge domain={s.domain} name={s.name} size={18} />
                      <div className="min-w-0">
                        <div className="truncate leading-tight">{s.domain}</div>
                        <div className="text-[10.5px] text-[var(--bz-ink-3)] truncate">{s.name}</div>
                      </div>
                    </div>
                    {s.activeVisitors > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-[var(--bz-teal)] shrink-0">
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
                  className="w-full flex items-center gap-2 rounded-[6px] px-2 py-1.5 text-[12.5px] font-medium text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)] hover:bg-[var(--bz-surface-muted)]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('addSite')}</span>
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="px-2 pb-2 flex justify-center">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            title={activeSite?.domain || '切换站点'}
            className="p-1 rounded-[7px] hover:bg-black/5 dark:hover:bg-white/5"
          >
            <SiteFaviconBadge domain={activeSite?.domain} name={activeSite?.name} size={22} />
          </button>
        </div>
      )}

      {/* Recessed Clean Navigation (Zero Noisy Group Headers) */}
      <nav className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5" aria-label="主导航">
        {/* Portfolio Summary */}
        <button
          type="button"
          title={t('navSites')}
          onClick={() => {
            setPage('sites');
            setMobileOpen(false);
          }}
          className={navItemClass(page === 'sites')}
        >
          <Layers
            className={`w-[15.5px] h-[15.5px] shrink-0 ${
              page === 'sites' ? 'text-[var(--bz-ink)]' : 'text-[var(--bz-ink-3)]'
            }`}
          />
          {!collapsed && (
            <>
              <span className="flex-1 text-left truncate">{t('navSites')}</span>
              <span className="text-[10.5px] font-semibold tabular-nums px-1.5 py-0.5 rounded-[4px] border border-[var(--bz-border)] bg-[var(--bz-canvas)] text-[var(--bz-ink-3)] leading-none">
                {sites.length}
              </span>
            </>
          )}
        </button>

        <div className="my-2 mx-1.5 border-t border-[var(--bz-border)]/80" />

        {PRIMARY_NAV.map(renderNavItem)}

        <div className="my-2 mx-1.5 border-t border-[var(--bz-border)]/80" />

        {DIMENSION_NAV.map(renderNavItem)}

        <div className="my-2 mx-1.5 border-t border-[var(--bz-border)]/80" />

        {INTEL_NAV.map(renderNavItem)}
      </nav>

      {/* Bottom Footer */}
      <div className="p-2 space-y-1 shrink-0">
        <button
          type="button"
          title={t('navSettings')}
          onClick={() => {
            setPage('settings');
            setMobileOpen(false);
          }}
          className={navItemClass(page === 'settings')}
        >
          <Settings
            className={`w-[15.5px] h-[15.5px] shrink-0 ${
              page === 'settings' ? 'text-[var(--bz-ink)]' : 'text-[var(--bz-ink-3)]'
            }`}
          />
          {!collapsed && <span className="flex-1 text-left truncate">{t('navSettings')}</span>}
        </button>

        {!collapsed && user && (
          <div className="mt-1 pt-2 border-t border-[var(--bz-border)]/80 flex items-center justify-between gap-2 px-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-5 h-5 rounded-full bg-[var(--bz-ink)] text-[var(--bz-canvas)] text-[10.5px] font-semibold flex items-center justify-center shrink-0">
                {(user.name || 'A')[0].toUpperCase()}
              </span>
              <span className="text-[12px] font-medium text-[var(--bz-ink-2)] truncate">
                {user.name}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="bz-btn-ghost p-1 text-[var(--bz-ink-3)] hover:text-[var(--bz-rose)]"
              title={t('signOut')}
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bz-bg)] text-[var(--bz-ink)]">
      {/* Recessed Borderless Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col fixed inset-y-0 left-0 z-30 bg-[var(--bz-bg)] transition-all duration-200 ${
          collapsed ? 'w-[60px]' : 'w-[220px]'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px] bz-backdrop-enter"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-[248px] max-w-[85vw] bg-[var(--bz-bg)] h-full shadow-2xl bz-drawer-left-enter">
            {sidebarContent}
          </aside>
        </div>
      )}

      {isFetching && <div className="bz-top-progress" aria-hidden="true" />}

      {/* Inset Rounded Main Canvas (Dub / Vercel / Linear Workbench Shell) */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          collapsed ? 'lg:pl-[60px]' : 'lg:pl-[220px]'
        }`}
      >
        <div
          className="flex-1 flex flex-col min-w-0 bg-[var(--bz-canvas)] lg:my-2 lg:mr-2.5 lg:rounded-[12px] lg:border lg:border-[var(--bz-border)]"
          style={{ boxShadow: 'var(--bz-shadow-canvas)' }}
        >
          {/* Slim Integrated Canvas Header */}
          <header className="sticky top-0 z-20 bz-glass lg:rounded-t-[12px] border-b border-[var(--bz-border)]">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-[52px] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  className="bz-btn-ghost p-1.5 lg:hidden"
                  aria-label="打开菜单"
                >
                  <Menu className="w-4.5 h-4.5" />
                </button>
                <h1 className="text-[14.5px] font-semibold tracking-tight text-[var(--bz-ink)] truncate">
                  {pageTitleMap[page]}
                </h1>
                {page !== 'sites' && activeSite && (
                  <span className="hidden sm:inline-flex items-center gap-1.5 text-[12px] text-[var(--bz-ink-3)] truncate">
                    <span>/</span>
                    <span className="font-medium text-[var(--bz-ink-2)] truncate">
                      {activeSite.domain}
                    </span>
                  </span>
                )}
                {page !== 'sites' && (activeSite?.activeVisitors ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => setPage('realtime')}
                    className="hidden md:inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium border border-[var(--bz-border)] bg-[var(--bz-surface)] hover:border-[var(--bz-border-strong)] transition-colors tabular-nums"
                    title={lang === 'en' ? 'View live visitors' : '点击查看实时访客流'}
                  >
                    <span className="bz-live-dot" />
                    <span className="text-[var(--bz-ink-2)]">
                      <strong className="font-semibold text-[var(--bz-ink)]">
                        {activeSite?.activeVisitors}
                      </strong>{' '}
                      {lang === 'en' ? 'online' : '在线'}
                    </span>
                  </button>
                )}
                {page !== 'sites' && activeSite?.config.isDemo && (
                  <span className="hidden sm:inline-flex items-center rounded-[5px] px-1.5 py-0.5 text-[10.5px] font-semibold bg-[var(--bz-amber-soft)] text-[var(--bz-amber)]">
                    {lang === 'en' ? 'Demo' : '演示'}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {showDateBar && (
                  <div className="flex items-center gap-1.5">
                    <div
                      className="hidden md:inline-flex items-center rounded-[8px] p-0.5 border border-[var(--bz-border)]"
                      style={{ background: 'var(--bz-surface-muted)' }}
                    >
                      {DATE_PRESETS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => applyPreset(item.id)}
                          className={`px-2.5 py-1 text-[11.5px] rounded-[6px] transition-all ${
                            preset === item.id
                              ? 'bg-[var(--bz-surface)] text-[var(--bz-ink)] shadow-2xs font-semibold'
                              : 'font-medium text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)]'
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
                        className="bz-btn-secondary px-2.5 py-1 text-[11.5px] tabular-nums h-[29px]"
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
                            className="bz-pop-enter absolute right-0 top-[calc(100%+6px)] z-40 bz-card p-3.5 w-72 space-y-3"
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
                                  className={`px-2 py-1 text-xs rounded-[6px] ${
                                    preset === item.id
                                      ? 'bg-[var(--bz-ink)] text-[var(--bz-canvas)] font-semibold'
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
                                  className="bz-input py-1 text-xs"
                                />
                              </label>
                              <label className="text-xs text-[var(--bz-ink-2)] space-y-1">
                                <span>{lang === 'en' ? 'To' : '结束日期'}</span>
                                <input
                                  type="date"
                                  value={customTo}
                                  min={customFrom}
                                  onChange={(e) => setCustomTo(e.target.value)}
                                  className="bz-input py-1 text-xs"
                                />
                              </label>
                            </div>
                            <label className="flex items-center justify-between text-xs text-[var(--bz-ink-2)] pt-1">
                              <span>{t('comparePrev')}</span>
                              <input
                                type="checkbox"
                                checked={compare}
                                onChange={(e) => setCompare(e.target.checked)}
                                className="accent-[var(--bz-accent)] w-3.5 h-3.5"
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
                                {lang === 'en' ? 'Apply' : '应用'}
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setCompare(!compare)}
                      className={`hidden lg:inline-flex items-center gap-1 rounded-[8px] border px-2.5 h-[29px] text-[11.5px] transition-all ${
                        compare
                          ? 'border-[var(--bz-border-strong)] bg-[var(--bz-surface-muted)] text-[var(--bz-ink)] font-semibold'
                          : 'border-[var(--bz-border)] bg-[var(--bz-surface)] text-[var(--bz-ink-3)] hover:text-[var(--bz-ink)]'
                      }`}
                      title={lang === 'en' ? 'Toggle period comparison (C)' : '开启 / 关闭上一周期对照线 (C)'}
                    >
                      <GitCompareArrows className="w-3.5 h-3.5" />
                      <span>{lang === 'en' ? 'Compare' : '环比'}</span>
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleManualRefresh}
                  className="bz-btn-ghost p-1.5"
                  title={`${t('refresh')} (R)`}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 transition-transform ${
                      isFetching || manualSpin ? 'animate-spin text-[var(--bz-accent)]' : ''
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => setShortcutsOpen(true)}
                  className="bz-btn-ghost p-1.5 hidden xl:inline-flex"
                  title={lang === 'en' ? 'Keyboard Shortcuts (?)' : '键盘快捷键指南 (?)'}
                  aria-label="快捷键指南"
                >
                  <Keyboard className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}
                  className="bz-btn-ghost px-1.5 py-1 text-[11.5px] font-semibold"
                  title="Switch Language"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span>{lang === 'zh' ? 'EN' : '中'}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  className="bz-btn-ghost p-1.5"
                  title={theme === 'dark' ? '切换浅色白昼模式 (D)' : '切换石墨暗夜模式 (D)'}
                >
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* Active Cross-Filter Pills Strip */}
            {activeFilters.length > 0 && showDateBar && (
              <div className="max-w-[1440px] mx-auto px-4 sm:px-6 pb-2.5 flex items-center flex-wrap gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--bz-ink-3)]">
                  <Filter className="w-3 h-3" />
                  {lang === 'en' ? 'Filter' : '筛选'}
                </span>
                {activeFilters.map(([key, val]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => removeFilter(key as keyof typeof filters)}
                    className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--bz-border-strong)] bg-[var(--bz-surface-muted)] hover:bg-[var(--bz-surface-hover)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--bz-ink)] transition-colors"
                  >
                    <span className="text-[var(--bz-ink-3)]">
                      {(lang === 'en' ? FILTER_LABELS_EN[key] : FILTER_LABELS_ZH[key]) ?? key}:
                    </span>
                    <span className="font-semibold">{formatFilterValue(key, String(val))}</span>
                    <X className="w-3 h-3 text-[var(--bz-ink-3)]" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-[11.5px] text-[var(--bz-ink-3)] hover:text-[var(--bz-rose)] px-1.5"
                >
                  {t('clearFilters')}
                </button>
              </div>
            )}
          </header>

          {/* Main Page Container */}
          <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5">
            <div key={`${activeSite?.id ?? 'none'}:${page}`} className="bz-page-enter">
              {children}
            </div>
          </main>
        </div>
      </div>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onOpenAddSite={onOpenAddSite}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />
      <PageInspectorDrawer />
      <ToastViewport toasts={toasts} onDismiss={dismissToast} />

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
                { keys: ['D'], label: lang === 'en' ? 'Toggle Theme' : '切换白昼 / 暗夜主题' },
                { keys: ['ESC'], label: lang === 'en' ? 'Clear Filters' : '清空当前交叉筛选' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-2 py-1 border-b border-[var(--bz-border)] last:border-0">
                  <span className="text-[var(--bz-ink)]">{row.label}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    {row.keys.map((k) => (
                      <kbd
                        key={k}
                        className="px-1.5 py-0.5 rounded-[5px] border border-[var(--bz-border-strong)] bg-[var(--bz-surface-muted)] font-mono text-[10.5px] font-semibold text-[var(--bz-ink-2)]"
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
                ['2', lang === 'en' ? 'Realtime' : '实时访客'],
                ['3', lang === 'en' ? 'Traffic & Bots' : '访问明细'],
                ['4', lang === 'en' ? 'Acquisition' : '来源与推广'],
                ['5', lang === 'en' ? 'Content & Vitals' : '内容与性能'],
                ['6', lang === 'en' ? 'Audience & Map' : '访客与地域'],
                ['7', lang === 'en' ? 'Funnels & Goals' : '转化与漏斗'],
                ['8', lang === 'en' ? 'SEO Audit' : 'SEO 体检'],
                ['9', lang === 'en' ? 'Baize AI' : '白泽 AI'],
                ['0', lang === 'en' ? 'Site Settings' : '站点设置'],
              ].map(([k, label]) => (
                <div key={k} className="flex items-center justify-between gap-2 py-0.5">
                  <span className="text-[var(--bz-ink-2)]">{label}</span>
                  <kbd className="px-1.5 py-0.5 rounded-[5px] border border-[var(--bz-border-strong)] bg-[var(--bz-surface-muted)] font-mono text-[10.5px] font-semibold text-[var(--bz-ink-2)]">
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
