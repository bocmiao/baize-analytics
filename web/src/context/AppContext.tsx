import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { AnalyticsFilters, PortfolioMeta, SiteWithSummary, UserProfile } from '@shared/types';
import { apiFetch } from '@/lib/api';
import { shiftDays } from '@/lib/format';
import { createTranslator, type Lang } from '@/lib/i18n';

export type NavPage =
  | 'overview'
  | 'realtime'
  | 'traffic'
  | 'acquisition'
  | 'content'
  | 'audience'
  | 'behavior'
  | 'seo'
  | 'ai'
  | 'sites'
  | 'settings';

export type DatePreset = 'today' | 'yesterday' | '7d' | '30d' | '90d' | 'custom';
export type SettingsSectionKey = 'general' | 'privacy' | 'shares' | 'team' | 'ops';

export interface ToastItem {
  id: string;
  tone: 'info' | 'success' | 'error';
  message: string;
}

const VALID_PAGES: NavPage[] = [
  'overview', 'realtime', 'traffic', 'acquisition', 'content',
  'audience', 'behavior', 'seo', 'ai', 'sites', 'settings',
];

const FILTER_KEYS: Array<keyof AnalyticsFilters> = [
  'path', 'channel', 'referrer', 'country', 'region', 'city',
  'device', 'browser', 'os', 'utmSource', 'utmMedium', 'utmCampaign',
  'eventName', 'visitorType',
];

interface AppContextValue {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, fallback?: string) => string;

  user: UserProfile | null;
  authChecked: boolean;
  setupRequired: boolean;
  setupTokenRequired: boolean;
  publicUrl: string;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;

  sites: SiteWithSummary[];
  portfolio: PortfolioMeta | null;
  sitesLoading: boolean;
  activeSiteId: string;
  activeSite: SiteWithSummary | null;
  setActiveSiteId: (id: string) => void;
  refreshSites: () => Promise<SiteWithSummary[]>;

  page: NavPage;
  setPage: (p: NavPage) => void;
  settingsSection: SettingsSectionKey;
  openSiteSettings: (siteId: string, section?: SettingsSectionKey) => void;

  preset: DatePreset;
  from: string;
  to: string;
  applyPreset: (p: Exclude<DatePreset, 'custom'>) => void;
  setCustomRange: (from: string, to: string) => void;
  compare: boolean;
  setCompare: (v: boolean) => void;
  filters: AnalyticsFilters;
  setFilter: <K extends keyof AnalyticsFilters>(key: K, value: AnalyticsFilters[K]) => void;
  removeFilter: (key: keyof AnalyticsFilters) => void;
  clearFilters: () => void;

  inspectedPath: string | null;
  setInspectedPath: (path: string | null) => void;

  refreshTick: number;
  triggerRefresh: () => void;

  toasts: ToastItem[];
  notify: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function readInitialTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function readInitialLang(): Lang {
  try {
    const saved = localStorage.getItem('baize-lang');
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {}
  return 'zh';
}

function resolvePresetDates(preset: Exclude<DatePreset, 'custom'>): { from: string; to: string } {
  if (preset === 'today') {
    const t = shiftDays(0);
    return { from: t, to: t };
  }
  if (preset === 'yesterday') {
    const y = shiftDays(1);
    return { from: y, to: y };
  }
  if (preset === '7d') return { from: shiftDays(6), to: shiftDays(0) };
  if (preset === '30d') return { from: shiftDays(29), to: shiftDays(0) };
  return { from: shiftDays(89), to: shiftDays(0) };
}

function readUrlState() {
  const sp = new URLSearchParams(window.location.search);
  const rawPage = sp.get('page') as NavPage | null;
  const rawPreset = sp.get('preset') as DatePreset | null;
  const fromParam = sp.get('from');
  const toParam = sp.get('to');
  const compareParam = sp.get('compare');

  const filters: AnalyticsFilters = {};
  for (const key of FILTER_KEYS) {
    const val = sp.get(key);
    if (val) {
      if (key === 'visitorType') {
        if (val === 'new' || val === 'returning') filters.visitorType = val;
      } else {
        (filters as Record<string, string>)[key] = val;
      }
    }
  }

  let preset: DatePreset = 'today';
  let { from, to } = resolvePresetDates('today');

  // Relative presets ALWAYS resolve against current real calendar day (never freeze on yesterday's URL date)
  if (rawPreset && ['today', 'yesterday', '7d', '30d', '90d'].includes(rawPreset)) {
    preset = rawPreset;
    ({ from, to } = resolvePresetDates(rawPreset as Exclude<DatePreset, 'custom'>));
  } else if (
    fromParam &&
    toParam &&
    /^\d{4}-\d{2}-\d{2}$/.test(fromParam) &&
    /^\d{4}-\d{2}-\d{2}$/.test(toParam)
  ) {
    preset = 'custom';
    from = fromParam;
    to = toParam;
  }

  return {
    page: rawPage && VALID_PAGES.includes(rawPage) ? rawPage : 'overview',
    siteId: sp.get('site') || '',
    preset,
    from,
    to,
    compare: compareParam === '0' ? false : true,
    filters,
  };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<'light' | 'dark'>(readInitialTheme);
  const [lang, setLangState] = useState<Lang>(readInitialLang);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [setupTokenRequired, setSetupTokenRequired] = useState(false);
  const [publicUrl, setPublicUrl] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.origin : '',
  );

  const [sites, setSites] = useState<SiteWithSummary[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioMeta | null>(null);
  const [sitesLoading, setSitesLoading] = useState(false);

  const initialUrl = useMemo(() => readUrlState(), []);
  const [page, setPageState] = useState<NavPage>(initialUrl.page);
  const [settingsSection, setSettingsSection] = useState<SettingsSectionKey>('general');
  const [activeSiteId, setActiveSiteIdState] = useState<string>(initialUrl.siteId);
  const [preset, setPreset] = useState<DatePreset>(initialUrl.preset);
  const [from, setFrom] = useState<string>(initialUrl.from);
  const [to, setTo] = useState<string>(initialUrl.to);
  const [compare, setCompare] = useState<boolean>(initialUrl.compare);
  const [filters, setFilters] = useState<AnalyticsFilters>(initialUrl.filters);
  const [inspectedPath, setInspectedPath] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, tone, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const toggleTheme = useCallback(() => {
    const applySwitch = () => {
      setTheme((prev) => {
        const next = prev === 'dark' ? 'light' : 'dark';
        document.documentElement.dataset.theme = next;
        document.documentElement.classList.toggle('dark', next === 'dark');
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', next === 'dark' ? '#090e1a' : '#f6f8fb');
        try {
          localStorage.setItem('baize-theme', next);
        } catch {}
        return next;
      });
    };

    const doc = document as Document & { startViewTransition?: (cb: () => void) => void };
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (doc.startViewTransition && !reduceMotion) {
      doc.startViewTransition(applySwitch);
    } else {
      applySwitch();
    }
  }, []);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    document.documentElement.lang = l === 'en' ? 'en' : 'zh-CN';
    try {
      localStorage.setItem('baize-lang', l);
    } catch {}
  }, []);

  // Keep relative presets ('today', 'yesterday', '7d', '30d', '90d') rolled forward across midnight
  useEffect(() => {
    if (preset === 'custom') return;
    const syncLiveCalendarDay = () => {
      const expected = resolvePresetDates(preset);
      setFrom((prev) => (prev === expected.from ? prev : expected.from));
      setTo((prev) => (prev === expected.to ? prev : expected.to));
    };
    syncLiveCalendarDay();
    const timer = setInterval(syncLiveCalendarDay, 60_000);
    window.addEventListener('focus', syncLiveCalendarDay);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', syncLiveCalendarDay);
    };
  }, [preset]);

  // Synchronize complete workspace state (site, page, date range, compare, filters) to URL
  useEffect(() => {
    if (!window.location.pathname.startsWith('/app')) return;
    const sp = new URLSearchParams();
    if (activeSiteId) sp.set('site', activeSiteId);
    if (page !== 'overview') sp.set('page', page);
    if (preset === 'custom') {
      sp.set('preset', 'custom');
      sp.set('from', from);
      sp.set('to', to);
    } else if (preset !== 'today') {
      sp.set('preset', preset);
    }
    if (!compare) sp.set('compare', '0');
    for (const key of FILTER_KEYS) {
      const val = filters[key];
      if (val) sp.set(key, String(val));
    }
    const qs = sp.toString();
    window.history.replaceState(null, '', `/app${qs ? `?${qs}` : ''}`);
  }, [activeSiteId, page, preset, from, to, compare, filters]);

  const setPage = useCallback((next: NavPage) => {
    setPageState(next);
    setInspectedPath(null);
  }, []);

  const setActiveSiteId = useCallback((id: string) => {
    setActiveSiteIdState(id);
    setFilters({});
    setInspectedPath(null);
  }, []);

  const openSiteSettings = useCallback((siteId: string, section: SettingsSectionKey = 'general') => {
    setActiveSiteIdState(siteId);
    setFilters({});
    setInspectedPath(null);
    setSettingsSection(section);
    setPageState('settings');
  }, []);

  const applyPreset = useCallback((p: Exclude<DatePreset, 'custom'>) => {
    setPreset(p);
    if (p === 'today') {
      const t = shiftDays(0);
      setFrom(t);
      setTo(t);
    } else if (p === 'yesterday') {
      const y = shiftDays(1);
      setFrom(y);
      setTo(y);
    } else if (p === '7d') {
      setFrom(shiftDays(6));
      setTo(shiftDays(0));
    } else if (p === '30d') {
      setFrom(shiftDays(29));
      setTo(shiftDays(0));
    } else if (p === '90d') {
      setFrom(shiftDays(89));
      setTo(shiftDays(0));
    }
  }, []);

  const setCustomRange = useCallback((nextFrom: string, nextTo: string) => {
    setPreset('custom');
    setFrom(nextFrom);
    setTo(nextTo);
  }, []);

  const setFilter = useCallback(<K extends keyof AnalyticsFilters>(key: K, value: AnalyticsFilters[K]) => {
    setFilters((prev) => {
      if (!value || prev[key] === value) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return { ...prev, [key]: value };
    });
  }, []);

  const removeFilter = useCallback((key: keyof AnalyticsFilters) => {
    setFilters((prev) => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  }, []);

  const clearFilters = useCallback(() => setFilters({}), []);

  const refreshSites = useCallback(async () => {
    setSitesLoading(true);
    try {
      const res = await apiFetch<{ sites: SiteWithSummary[]; portfolio?: PortfolioMeta }>('/api/sites');
      setSites(res.sites);
      if (res.portfolio) setPortfolio(res.portfolio);
      setActiveSiteIdState((prev) => {
        if (prev && res.sites.some((s) => s.id === prev)) return prev;
        return res.sites[0]?.id ?? '';
      });
      return res.sites;
    } catch {
      return [];
    } finally {
      setSitesLoading(false);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const status = await apiFetch<{ setupRequired: boolean; setupTokenRequired: boolean; publicUrl?: string }>('/api/auth/status');
      setSetupRequired(status.setupRequired);
      setSetupTokenRequired(status.setupTokenRequired);
      if (status.publicUrl && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(status.publicUrl)) {
        setPublicUrl(status.publicUrl.replace(/\/$/, ''));
      }
      if (status.setupRequired) {
        setUser(null);
      } else {
        try {
          const me = await apiFetch<{ user: UserProfile }>('/api/auth/me');
          setUser(me.user);
        } catch {
          setUser(null);
        }
      }
    } catch {
      setUser(null);
    } finally {
      setAuthChecked(true);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST', body: {} });
    } catch {}
    setUser(null);
    setSites([]);
    window.location.href = '/login';
  }, []);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  useEffect(() => {
    if (user) {
      void refreshSites();
    }
  }, [user, refreshSites, refreshTick]);

  useEffect(() => {
    const onUnauthorized = () => {
      setUser(null);
      if (window.location.pathname.startsWith('/app')) {
        window.location.href = '/login';
      }
    };
    window.addEventListener('baize:unauthorized', onUnauthorized);
    return () => window.removeEventListener('baize:unauthorized', onUnauthorized);
  }, []);

  const t = useMemo(() => createTranslator(lang), [lang]);
  const activeSite = useMemo(
    () => sites.find((s) => s.id === activeSiteId) ?? sites[0] ?? null,
    [sites, activeSiteId],
  );

  const value: AppContextValue = {
    theme,
    toggleTheme,
    lang,
    setLang,
    t,
    user,
    authChecked,
    setupRequired,
    setupTokenRequired,
    publicUrl,
    refreshAuth,
    logout,
    sites,
    portfolio,
    sitesLoading,
    activeSiteId: activeSite?.id ?? '',
    activeSite,
    setActiveSiteId,
    refreshSites,
    page,
    setPage,
    settingsSection,
    openSiteSettings,
    preset,
    from,
    to,
    applyPreset,
    setCustomRange,
    compare,
    setCompare,
    filters,
    setFilter,
    removeFilter,
    clearFilters,
    inspectedPath,
    setInspectedPath,
    refreshTick,
    triggerRefresh: () => setRefreshTick((n) => n + 1),
    toasts,
    notify,
    dismissToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
