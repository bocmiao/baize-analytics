import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  BarChart2,
  BookmarkPlus,
  LineChart,
  Sparkles,
  Table2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import type { BreakdownItem, OverviewPeriodRow, OverviewResponse } from '@shared/types';
import { apiFetch, buildQuery } from '@/lib/api';
import { useApp, type DatePreset } from '@/context/AppContext';
import {
  AnimatedNumber,
  Badge,
  BreakdownBarList,
  Card,
  CardHeader,
  LoadingSkeleton,
  Modal,
  Select,
  UnderlineTabs,
} from '@/components/ui/Primitives';
import {
  BrowserIcon,
  CountryFlag,
  DeviceIcon,
  OsIcon,
  ReferrerIcon,
} from '@/components/ui/BrandIcons';
import { ChinaGeoMap, TrendAreaChart } from '@/components/charts/EChart';
import {
  channelLabel,
  countryLabel,
  deviceLabel,
  formatDateStr,
  formatDuration,
  formatDurationClock,
  formatNumber,
  formatPercent,
  isChinaProvinceKey,
  provinceLabel,
  shiftDays,
} from '@/lib/format';

type MetricKey =
  | 'uniqueIps'
  | 'uv'
  | 'pv'
  | 'sessions'
  | 'bounceRate'
  | 'avgDuration'
  | 'newVisitors';

type PageTab = 'visited' | 'entry' | 'exit' | 'directory';
type SourceTab = 'referrer' | 'channel' | 'engine' | 'ai';
type GeoTab = 'china' | 'city' | 'country';
type TechTab = 'browser' | 'device' | 'os' | 'visitor';

function cleanPageTitle(rawTitle: unknown, siteName?: string, domain?: string): string | undefined {
  if (typeof rawTitle !== 'string') return undefined;
  let t = rawTitle.trim();
  if (!t) return undefined;
  // Strip trailing site suffix like " - SiteName" or " | domain" for cleaner scannability
  for (const suffix of [siteName, domain].filter(Boolean) as string[]) {
    const escaped = suffix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    t = t.replace(new RegExp(`\\s*[|\\-—·•]\\s*${escaped}\\s*$`, 'i'), '').trim();
  }
  return t || rawTitle.trim();
}

export function OverviewPage() {
  const {
    activeSite,
    preset,
    from,
    to,
    applyPreset,
    setCustomRange,
    compare,
    filters,
    setFilter,
    clearFilters,
    setInspectedPath,
    setPage,
    refreshTick,
    triggerRefresh,
    lang,
    notify,
  } = useApp();
  const en = lang === 'en';

  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [metric, setMetric] = useState<MetricKey>('uniqueIps');
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const [showLedger, setShowLedger] = useState(false);

  const [pageTab, setPageTab] = useState<PageTab>('visited');
  const [sourceTab, setSourceTab] = useState<SourceTab>('referrer');
  const [geoTab, setGeoTab] = useState<GeoTab>('china');
  const [techTab, setTechTab] = useState<TechTab>('browser');

  const [zoomOrigin, setZoomOrigin] = useState<{ from: string; to: string; preset: DatePreset } | null>(null);

  const [noteModal, setNoteModal] = useState(false);
  const [noteDate, setNoteDate] = useState(() => shiftDays(0));
  const [noteTitle, setNoteTitle] = useState('');
  const [noteCategory, setNoteCategory] = useState<'release' | 'campaign' | 'incident' | 'note'>('release');
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    if (!activeSite) return;
    const ctrl = new AbortController();
    setLoading(true);
    setError('');
    const qs = buildQuery({ from, to, compare, ...filters });
    apiFetch<OverviewResponse>(`/api/sites/${activeSite.id}/analytics/overview${qs}`, {
      signal: ctrl.signal,
    })
      .then((res) => setData(res))
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') {
          setError(err instanceof Error ? err.message : en ? 'Failed to load overview' : '加载概览失败');
        }
      })
      .finally(() => setLoading(false));
    return () => ctrl.abort();
  }, [activeSite, from, to, compare, filters, refreshTick, en]);

  const chinaProvinces = useMemo(() => {
    if (!data) return [];
    return data.topRegions
      .filter((r) => isChinaProvinceKey(r.key, r.extra?.country ? String(r.extra.country) : undefined))
      .slice()
      .sort((a, b) => b.uv - a.uv || b.pv - a.pv);
  }, [data]);

  const sortedCountries = useMemo(() => {
    if (!data) return [];
    return data.topCountries.slice().sort((a, b) => b.uv - a.uv || b.pv - a.pv);
  }, [data]);

  if (!activeSite) return null;

  async function handleAddAnnotation(e: React.FormEvent) {
    e.preventDefault();
    if (!activeSite) return;
    setSavingNote(true);
    try {
      await apiFetch(`/api/sites/${activeSite.id}/annotations`, {
        method: 'POST',
        body: { date: noteDate, title: noteTitle, category: noteCategory },
      });
      setNoteTitle('');
      setNoteModal(false);
      notify(en ? 'Milestone added' : '里程碑标注已添加', 'success');
      triggerRefresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : '添加失败', 'error');
    } finally {
      setSavingNote(false);
    }
  }

  async function handleDeleteAnnotation(id: string) {
    if (!activeSite) return;
    await apiFetch(`/api/sites/${activeSite.id}/annotations/${id}`, { method: 'DELETE' });
    notify(en ? 'Milestone removed' : '已移除标注', 'info');
    triggerRefresh();
  }

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <Card>
          <LoadingSkeleton rows={6} />
        </Card>
        <div className="grid lg:grid-cols-2 gap-4">
          <Card><LoadingSkeleton rows={6} /></Card>
          <Card><LoadingSkeleton rows={6} /></Card>
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <Card>
        <p className="text-sm text-[var(--bz-rose)]">{error}</p>
      </Card>
    );
  }

  if (!data) return null;

  const metricLabelMap: Record<MetricKey, string> = {
    uniqueIps: en ? 'Unique IPs' : '独立 IP',
    uv: en ? 'Visitors (UV)' : '访客数 (UV)',
    pv: en ? 'Pageviews (PV)' : '浏览量 (PV)',
    sessions: en ? 'Sessions' : '会话数',
    bounceRate: en ? 'Bounce Rate' : '跳出率',
    avgDuration: en ? 'Avg. Duration' : '平均时长',
    newVisitors: en ? 'New Visitors' : '新访客数',
  };

  const seriesValues: Array<number | null> = data.series.map((p) => {
    if (p.isFuture) return null;
    if (metric === 'bounceRate') return Number((p.bounceRate * 100).toFixed(2));
    return p[metric];
  });
  const prevSeriesValues: Array<number | null> | null =
    compare && data.previousSeries
      ? data.previousSeries.map((p) => {
          if (metric === 'bounceRate') return Number((p.bounceRate * 100).toFixed(2));
          return p[metric];
        })
      : null;

  const isSingleDay = from === to;
  const currentSeriesLabel = isSingleDay ? from : metricLabelMap[metric];
  const previousSeriesLabel = (() => {
    if (!isSingleDay) return en ? 'Previous period' : '上一周期';
    const d = new Date(`${from}T12:00:00`);
    d.setDate(d.getDate() - 1);
    return formatDateStr(d);
  })();

  const pulse = data.todayPulse;
  const fallbackRow = (pv: number, uv: number, ip: number): OverviewPeriodRow => ({
    ip,
    pv,
    uv,
    sessions: uv,
    bounceRate: null,
    avgDuration: null,
  });
  const todayRow = pulse?.today ?? fallbackRow(pulse?.todayPv ?? 0, pulse?.todayUv ?? 0, pulse?.todayIps ?? 0);
  const yesterdayRow = pulse?.yesterday ?? fallbackRow(pulse?.yesterdayFullPv ?? 0, 0, 0);
  const forecastRow = pulse?.forecast ?? fallbackRow(pulse?.forecastTodayPv ?? 0, 0, 0);
  const ySameRow =
    pulse?.yesterdaySameTime ??
    fallbackRow(pulse?.yesterdaySameTimePv ?? 0, pulse?.yesterdaySameTimeUv ?? 0, 0);

  const totalUv = Math.max(0, data.totals.uv);
  const totalPv = Math.max(0, data.totals.pv);
  const totalSessions = Math.max(0, data.totals.sessions);
  const newUv = Math.max(0, data.totals.newVisitors);
  const returningUv = Math.max(0, data.totals.returningVisitors);
  const newShare = totalUv > 0 ? (newUv / totalUv) * 100 : 0;
  const returningShare = totalUv > 0 ? (returningUv / totalUv) * 100 : 0;

  // Hero 6 KPI tab definitions (Dub.co / Vercel Web Analytics attached header architecture)
  const heroTabs: Array<{
    key: Exclude<MetricKey, 'newVisitors'>;
    label: string;
    num?: number;
    text: string;
    formatter?: (n: number) => string;
    delta?: number | null;
    invertDelta?: boolean;
    subLine: React.ReactNode;
  }> = [
    {
      key: 'uniqueIps',
      label: en ? 'Unique IPs' : '独立 IP',
      num: preset === 'today' ? todayRow.ip : data.totals.uniqueIps,
      text: formatNumber(preset === 'today' ? todayRow.ip : data.totals.uniqueIps),
      formatter: (n) => formatNumber(Math.round(n)),
      delta: data.delta?.uniqueIps,
      subLine:
        preset === 'today' ? (
          <span>
            昨 {formatNumber(yesterdayRow.ip)} · 预{' '}
            <strong className="font-medium text-[var(--bz-ink-2)]">{formatNumber(forecastRow.ip)}</strong>
            {forecastRow.ip > yesterdayRow.ip && yesterdayRow.ip > 0 ? '↑' : ''}
          </span>
        ) : data.previousTotals ? (
          <span>{en ? 'Prev' : '上期'} {formatNumber(data.previousTotals.uniqueIps)}</span>
        ) : null,
    },
    {
      key: 'uv',
      label: en ? 'Visitors (UV)' : '访客数 (UV)',
      num: preset === 'today' ? todayRow.uv : data.totals.uv,
      text: formatNumber(preset === 'today' ? todayRow.uv : data.totals.uv),
      formatter: (n) => formatNumber(Math.round(n)),
      delta: data.delta?.uv,
      subLine:
        preset === 'today' ? (
          <span>
            昨 {formatNumber(yesterdayRow.uv)} · 预{' '}
            <strong className="font-medium text-[var(--bz-ink-2)]">{formatNumber(forecastRow.uv)}</strong>
            {forecastRow.uv > yesterdayRow.uv && yesterdayRow.uv > 0 ? '↑' : ''}
          </span>
        ) : data.previousTotals ? (
          <span>{en ? 'Prev' : '上期'} {formatNumber(data.previousTotals.uv)}</span>
        ) : null,
    },
    {
      key: 'pv',
      label: en ? 'Pageviews (PV)' : '浏览量 (PV)',
      num: preset === 'today' ? todayRow.pv : data.totals.pv,
      text: formatNumber(preset === 'today' ? todayRow.pv : data.totals.pv),
      formatter: (n) => formatNumber(Math.round(n)),
      delta: data.delta?.pv,
      subLine:
        preset === 'today' ? (
          <span>
            昨 {formatNumber(yesterdayRow.pv)} · 预{' '}
            <strong className="font-medium text-[var(--bz-ink-2)]">{formatNumber(forecastRow.pv)}</strong>
            {forecastRow.pv > yesterdayRow.pv && yesterdayRow.pv > 0 ? '↑' : ''}
          </span>
        ) : data.previousTotals ? (
          <span>{en ? 'Prev' : '上期'} {formatNumber(data.previousTotals.pv)}</span>
        ) : null,
    },
    {
      key: 'sessions',
      label: en ? 'Sessions' : '会话数',
      num: preset === 'today' ? todayRow.sessions : data.totals.sessions,
      text: formatNumber(preset === 'today' ? todayRow.sessions : data.totals.sessions),
      formatter: (n) => formatNumber(Math.round(n)),
      delta: data.delta?.sessions,
      subLine:
        preset === 'today' ? (
          <span>
            昨 {formatNumber(yesterdayRow.sessions)} · 此时 {formatNumber(ySameRow.sessions)}
          </span>
        ) : data.previousTotals ? (
          <span>{en ? 'Prev' : '上期'} {formatNumber(data.previousTotals.sessions)}</span>
        ) : null,
    },
    {
      key: 'bounceRate',
      label: en ? 'Bounce Rate' : '跳出率',
      text: formatPercent(preset === 'today' ? todayRow.bounceRate : data.totals.bounceRate),
      delta: data.delta?.bounceRate,
      invertDelta: true,
      subLine:
        preset === 'today' ? (
          <span>昨 {formatPercent(yesterdayRow.bounceRate)}</span>
        ) : data.previousTotals ? (
          <span>{en ? 'Prev' : '上期'} {formatPercent(data.previousTotals.bounceRate)}</span>
        ) : null,
    },
    {
      key: 'avgDuration',
      label: en ? 'Avg. Duration' : '平均时长',
      text: formatDurationClock(preset === 'today' ? todayRow.avgDuration : data.totals.avgDuration),
      delta: data.delta?.avgDuration,
      subLine:
        preset === 'today' ? (
          <span>昨 {formatDurationClock(yesterdayRow.avgDuration)}</span>
        ) : data.previousTotals ? (
          <span>{en ? 'Prev' : '上期'} {formatDurationClock(data.previousTotals.avgDuration)}</span>
        ) : null,
    },
  ];

  // -------------------- Bento Card 1: Pages --------------------
  const exitPages = data.exitPages ?? [];
  const directories = data.directories ?? [];
  const activePageList: BreakdownItem[] =
    pageTab === 'entry'
      ? data.entryPages
      : pageTab === 'exit'
        ? exitPages
        : pageTab === 'directory'
          ? directories
          : data.topPages;

  const PAGE_MAX = 9;
  const restPagesCount = Math.max(0, activePageList.length - PAGE_MAX);
  const getPageMetricVal = (p: BreakdownItem) =>
    pageTab === 'entry'
      ? p.entries ?? p.sessions
      : pageTab === 'exit'
        ? p.exits ?? p.sessions
        : p.pv;
  const restPagesSum = activePageList
    .slice(PAGE_MAX)
    .reduce((acc, p) => acc + getPageMetricVal(p), 0);

  // -------------------- Bento Card 2: Sources --------------------
  const referrers = data.topReferrers ?? [];
  const channels = (data.topSources ?? []).slice().sort((a, b) => b.uv - a.uv || b.pv - a.pv);
  const engines = data.searchEngines ?? [];
  const aiSources = data.aiSources ?? [];
  const activeSourceList: BreakdownItem[] =
    sourceTab === 'channel'
      ? channels
      : sourceTab === 'engine'
        ? engines
        : sourceTab === 'ai'
          ? aiSources
          : referrers;

  const SRC_MAX = 9;
  const restSrcCount = Math.max(0, activeSourceList.length - SRC_MAX);
  const restSrcUv = activeSourceList.slice(SRC_MAX).reduce((acc, s) => acc + s.uv, 0);

  // -------------------- Bento Card 3: Geography --------------------
  const cities = data.topCities ?? [];
  const topChinaSlice = chinaProvinces.slice(0, 9);
  const restChinaUv = chinaProvinces.slice(9).reduce((acc, r) => acc + r.uv, 0);
  const nonChinaUv = Math.max(
    0,
    totalUv - chinaProvinces.reduce((acc, r) => acc + r.uv, 0),
  );

  // -------------------- Bento Card 4: Tech & Visitors --------------------
  const browsers = (data.browsers ?? []).slice().sort((a, b) => b.uv - a.uv || b.pv - a.pv);
  const devices = (data.devices ?? []).slice().sort((a, b) => b.uv - a.uv || b.pv - a.pv);
  const osList = (data.operatingSystems ?? []).slice().sort((a, b) => b.uv - a.uv || b.pv - a.pv);

  const desktopUv = data.devices.find((d) => d.key === 'desktop')?.uv ?? 0;
  const mobileUv = data.devices.find((d) => d.key === 'mobile')?.uv ?? 0;
  const otherUv = data.devices
    .filter((d) => d.key !== 'desktop' && d.key !== 'mobile')
    .reduce((acc, d) => acc + d.uv, 0);

  const hasActiveFilters = Object.keys(filters).length > 0;

  return (
    <div className="space-y-4">
      {/* Cross-filter active notice */}
      {hasActiveFilters && (
        <div className="rounded-[8px] px-3.5 py-2 border border-[var(--bz-border-strong)] bg-[var(--bz-surface-muted)] flex items-center justify-between gap-3 text-xs">
          <span className="text-[var(--bz-ink-2)]">
            {en
              ? 'Cross-filter active: all metrics and breakdowns below reflect matching visits only.'
              : '交叉筛选已生效：本页所有指标与下方切片均仅统计符合当前筛选条件的访问。'}
          </span>
          <button
            type="button"
            onClick={clearFilters}
            className="shrink-0 font-semibold text-[var(--bz-ink)] hover:text-[var(--bz-accent)]"
          >
            {en ? 'Reset All' : '恢复全站完整数据'}
          </button>
        </div>
      )}

      {/* ==================== 1. UNIFIED HERO ANALYTICAL WORKBENCH ==================== */}
      <Card padding="p-0" className="overflow-hidden">
        {/* Attached 6-Metric Header Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-[var(--bz-border)] border-b border-[var(--bz-border)]">
          {heroTabs.map((item) => {
            const active = metric === item.key;
            const hasDelta = item.delta !== null && item.delta !== undefined && Number.isFinite(item.delta);
            const isGood = hasDelta ? (item.invertDelta ? item.delta! < 0 : item.delta! > 0) : false;
            const isBad = hasDelta ? (item.invertDelta ? item.delta! > 0 : item.delta! < 0) : false;
            const deltaColor = isGood
              ? 'var(--bz-teal)'
              : isBad
                ? 'var(--bz-rose)'
                : 'var(--bz-ink-3)';

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setMetric(item.key)}
                className={`relative px-4 py-3.5 text-left transition-colors flex flex-col justify-between gap-1 ${
                  active
                    ? 'bg-[var(--bz-surface)]'
                    : 'bg-[var(--bz-surface-muted)]/35 hover:bg-[var(--bz-surface-hover)]'
                }`}
              >
                {active && (
                  <span
                    className="absolute inset-x-0 top-0 h-[2px] bg-[var(--bz-accent)]"
                    aria-hidden="true"
                  />
                )}
                <div className="flex items-center justify-between gap-1.5 w-full">
                  <span
                    className={`text-[11.5px] truncate ${
                      active
                        ? 'font-semibold text-[var(--bz-ink)]'
                        : 'font-medium text-[var(--bz-ink-3)]'
                    }`}
                  >
                    {item.label}
                  </span>
                  {hasDelta && (
                    <span
                      className="inline-flex items-center gap-0.2 text-[11px] font-semibold tabular-nums shrink-0"
                      style={{ color: deltaColor }}
                    >
                      {item.delta! >= 0 ? (
                        <ArrowUpRight className="w-3 h-3" />
                      ) : (
                        <ArrowDownRight className="w-3 h-3" />
                      )}
                      {Math.abs(item.delta!).toFixed(1)}%
                    </span>
                  )}
                </div>

                <div className="text-[23px] leading-tight font-semibold tracking-tight tabular-nums text-[var(--bz-ink)]">
                  {item.num !== undefined ? (
                    <AnimatedNumber value={item.num} formatter={item.formatter} />
                  ) : (
                    item.text
                  )}
                </div>

                <div className="text-[11px] text-[var(--bz-ink-3)] tabular-nums truncate min-h-[16px]">
                  {item.subLine}
                </div>
              </button>
            );
          })}
        </div>

        {/* Optional Expandable 4x6 Full 51.LA Reconciliation Matrix */}
        {showLedger && (
          <div className="border-b border-[var(--bz-border)] bg-[var(--bz-surface-muted)]/30 px-4 py-3 overflow-x-auto bz-tab-enter">
            <table className="w-full min-w-[600px] text-left border-collapse tabular-nums text-xs">
              <thead>
                <tr className="text-[11px] text-[var(--bz-ink-3)] border-b border-[var(--bz-border)]">
                  <th className="pb-2 pr-3 font-medium w-24">{en ? 'Period' : '时段对账'}</th>
                  <th className="pb-2 px-2 font-medium">{en ? 'Unique IPs' : '独立 IP'}</th>
                  <th className="pb-2 px-2 font-medium">{en ? 'Visitors (UV)' : '访客数 (UV)'}</th>
                  <th className="pb-2 px-2 font-medium">{en ? 'Pageviews (PV)' : '浏览量 (PV)'}</th>
                  <th className="pb-2 px-2 font-medium">{en ? 'Sessions' : '会话数'}</th>
                  <th className="pb-2 px-2 font-medium">{en ? 'Bounce Rate' : '跳出率'}</th>
                  <th className="pb-2 px-2 font-medium">{en ? 'Avg. Duration' : '平均访问时长'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bz-border-subtle)]">
                <tr className="font-semibold text-[var(--bz-ink)]">
                  <td className="py-1.5 pr-3 text-[var(--bz-ink-2)]">{en ? 'Today' : '今日累计'}</td>
                  <td className="py-1.5 px-2">{formatNumber(todayRow.ip)}</td>
                  <td className="py-1.5 px-2">{formatNumber(todayRow.uv)}</td>
                  <td className="py-1.5 px-2">{formatNumber(todayRow.pv)}</td>
                  <td className="py-1.5 px-2">{formatNumber(todayRow.sessions)}</td>
                  <td className="py-1.5 px-2">{formatPercent(todayRow.bounceRate)}</td>
                  <td className="py-1.5 px-2">{formatDurationClock(todayRow.avgDuration)}</td>
                </tr>
                <tr className="text-[var(--bz-ink-2)]">
                  <td className="py-1.5 pr-3 text-[var(--bz-ink-3)]">{en ? 'Yest. Same Time' : '昨日此时'}</td>
                  <td className="py-1.5 px-2">{formatNumber(ySameRow.ip)}</td>
                  <td className="py-1.5 px-2">{formatNumber(ySameRow.uv)}</td>
                  <td className="py-1.5 px-2">{formatNumber(ySameRow.pv)}</td>
                  <td className="py-1.5 px-2">{formatNumber(ySameRow.sessions)}</td>
                  <td className="py-1.5 px-2 text-[var(--bz-ink-3)]">—</td>
                  <td className="py-1.5 px-2 text-[var(--bz-ink-3)]">—</td>
                </tr>
                <tr className="text-[var(--bz-ink-2)]">
                  <td className="py-1.5 pr-3 text-[var(--bz-ink-3)]">{en ? 'Yesterday Full' : '昨日全天'}</td>
                  <td className="py-1.5 px-2">{formatNumber(yesterdayRow.ip)}</td>
                  <td className="py-1.5 px-2">{formatNumber(yesterdayRow.uv)}</td>
                  <td className="py-1.5 px-2">{formatNumber(yesterdayRow.pv)}</td>
                  <td className="py-1.5 px-2">{formatNumber(yesterdayRow.sessions)}</td>
                  <td className="py-1.5 px-2">{formatPercent(yesterdayRow.bounceRate)}</td>
                  <td className="py-1.5 px-2">{formatDurationClock(yesterdayRow.avgDuration)}</td>
                </tr>
                <tr className="text-[var(--bz-ink-2)]">
                  <td className="py-1.5 pr-3 text-[var(--bz-ink-3)]">{en ? 'Forecast Today' : '预计今日'}</td>
                  <td className="py-1.5 px-2">{formatNumber(forecastRow.ip)}</td>
                  <td className="py-1.5 px-2">{formatNumber(forecastRow.uv)}</td>
                  <td className="py-1.5 px-2">{formatNumber(forecastRow.pv)}</td>
                  <td className="py-1.5 px-2">{formatNumber(forecastRow.sessions)}</td>
                  <td className="py-1.5 px-2 text-[var(--bz-ink-3)]">—</td>
                  <td className="py-1.5 px-2 text-[var(--bz-ink-3)]">—</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Chart Control Sub-Bar */}
        <div className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bz-border-subtle)]">
          <div className="flex items-center flex-wrap gap-3 text-[11.5px] text-[var(--bz-ink-3)] tabular-nums">
            <button
              type="button"
              onClick={() => setPage('realtime')}
              className="inline-flex items-center gap-1.5 hover:text-[var(--bz-ink)] transition-colors"
            >
              <span className="bz-live-dot" />
              <span>
                {en ? 'Last 15m:' : '近 15 分钟活跃'}{' '}
                <strong className="font-semibold text-[var(--bz-ink)]">
                  {formatNumber(data.activeVisitors)}
                </strong>{' '}
                {en ? 'active' : '人'}
              </span>
            </button>
            {preset === 'today' && (
              <>
                <span className="text-[var(--bz-border-strong)]">·</span>
                <span>
                  {en ? 'Day elapsed' : '今日进度'} {pulse?.progressPercent ?? 0}%
                </span>
              </>
            )}
            {zoomOrigin && from === to && (
              <button
                type="button"
                onClick={() => {
                  if (zoomOrigin.preset !== 'custom') {
                    applyPreset(zoomOrigin.preset);
                  } else {
                    setCustomRange(zoomOrigin.from, zoomOrigin.to);
                  }
                  setZoomOrigin(null);
                }}
                className="bz-pop-enter inline-flex items-center gap-1 rounded-[5px] px-2 py-0.5 text-[11px] font-semibold border border-[var(--bz-border-strong)] bg-[var(--bz-surface-muted)] text-[var(--bz-ink)] hover:bg-[var(--bz-surface-hover)]"
              >
                <ArrowLeft className="w-3 h-3" />
                {en
                  ? `Back to ${zoomOrigin.from.slice(5)} → ${zoomOrigin.to.slice(5)}`
                  : `返回 ${zoomOrigin.from.slice(5)} → ${zoomOrigin.to.slice(5)}`}
              </button>
            )}
          </div>

          <div className="flex items-center flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setMetric(metric === 'newVisitors' ? 'uniqueIps' : 'newVisitors')}
              className={`rounded-[6px] px-2 py-1 text-[11.5px] font-medium border transition-colors ${
                metric === 'newVisitors'
                  ? 'border-[var(--bz-border-strong)] bg-[var(--bz-surface-muted)] text-[var(--bz-ink)] font-semibold'
                  : 'border-transparent text-[var(--bz-ink-3)] hover:text-[var(--bz-ink)] hover:bg-[var(--bz-surface-muted)]'
              }`}
            >
              {en ? 'New Visitors' : '新访客曲线'}
            </button>

            <button
              type="button"
              onClick={() => setShowLedger((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-[11.5px] font-medium border transition-colors ${
                showLedger
                  ? 'border-[var(--bz-border-strong)] bg-[var(--bz-surface-muted)] text-[var(--bz-ink)] font-semibold'
                  : 'border-transparent text-[var(--bz-ink-3)] hover:text-[var(--bz-ink)] hover:bg-[var(--bz-surface-muted)]'
              }`}
              title={en ? 'Toggle full today/yesterday/forecast table' : '展开 / 收起今日、昨日、预计今日完整对账表'}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>{en ? 'Ledger' : '对账表'}</span>
            </button>

            <div className="inline-flex items-center rounded-[6px] p-0.5 border border-[var(--bz-border)] bg-[var(--bz-surface-muted)]">
              <button
                type="button"
                onClick={() => setChartType('area')}
                className={`p-1 rounded-[4px] transition-all ${
                  chartType === 'area'
                    ? 'bg-[var(--bz-surface)] text-[var(--bz-ink)] shadow-2xs'
                    : 'text-[var(--bz-ink-3)] hover:text-[var(--bz-ink)]'
                }`}
                title={en ? 'Line chart' : '趋势折线图'}
              >
                <LineChart className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setChartType('bar')}
                className={`p-1 rounded-[4px] transition-all ${
                  chartType === 'bar'
                    ? 'bg-[var(--bz-surface)] text-[var(--bz-ink)] shadow-2xs'
                    : 'text-[var(--bz-ink-3)] hover:text-[var(--bz-ink)]'
                }`}
                title={en ? 'Bar chart' : '柱状图'}
              >
                <BarChart2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setNoteDate(to);
                setNoteModal(true);
              }}
              className="bz-btn-ghost py-1 px-2 text-[11.5px]"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{en ? 'Note' : '标注'}</span>
            </button>

            <button
              type="button"
              onClick={() => setPage('ai')}
              className="bz-btn-secondary py-1 px-2.5 text-[11.5px]"
            >
              <Sparkles className="w-3 h-3 text-[var(--bz-accent)]" />
              <span>{en ? 'Ask AI' : 'AI 解读'}</span>
            </button>
          </div>
        </div>

        {/* Precision Trend Canvas */}
        <div className="px-3 pt-2 pb-2.5">
          <TrendAreaChart
            labels={data.series.map((p) =>
              data.granularity === 'hour' && isSingleDay
                ? p.label.split(' ')[1]?.slice(0, 5) ?? `${p.label}:00`
                : p.label,
            )}
            values={seriesValues}
            previousValues={prevSeriesValues}
            seriesName={currentSeriesLabel}
            previousName={previousSeriesLabel}
            showLegend={Boolean(compare && prevSeriesValues?.length)}
            chartType={chartType}
            annotations={data.annotations}
            height={264}
            valueFormatter={
              metric === 'bounceRate'
                ? (v) => `${v}%`
                : metric === 'avgDuration'
                  ? (v) => formatDuration(v, lang)
                  : undefined
            }
            onPointClick={
              data.granularity === 'day' && from !== to
                ? (idx) => {
                    const targetBucket = data.series[idx]?.bucket;
                    if (targetBucket && /^\d{4}-\d{2}-\d{2}$/.test(targetBucket)) {
                      setZoomOrigin({ from, to, preset });
                      setCustomRange(targetBucket, targetBucket);
                      notify(
                        en
                          ? `Zoomed into ${targetBucket}`
                          : `已下钻至 ${targetBucket} 当日 24 小时明细`,
                        'info',
                      );
                    }
                  }
                : undefined
            }
          />
        </div>

        {/* Milestone Annotations Strip */}
        {data.annotations && data.annotations.length > 0 && (
          <div className="px-4 py-2 border-t border-[var(--bz-border-subtle)] bg-[var(--bz-surface-muted)]/30 flex items-center flex-wrap gap-1.5">
            <span className="text-[11px] font-medium text-[var(--bz-ink-3)]">
              {en ? 'Milestones:' : '里程碑:'}
            </span>
            {data.annotations.map((note) => (
              <span
                key={note.id}
                className="inline-flex items-center gap-1.5 rounded-[5px] px-2 py-0.5 text-[11px] font-medium border border-[var(--bz-border)] bg-[var(--bz-surface)]"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{
                    background:
                      note.category === 'campaign'
                        ? 'var(--bz-teal)'
                        : note.category === 'incident'
                          ? 'var(--bz-rose)'
                          : 'var(--bz-accent)',
                  }}
                />
                <span className="tabular-nums text-[var(--bz-ink-3)]">{note.date.slice(5)}</span>
                <span className="text-[var(--bz-ink)]">{note.title}</span>
                <button
                  type="button"
                  onClick={() => void handleDeleteAnnotation(note.id)}
                  className="text-[var(--bz-ink-3)] hover:text-[var(--bz-rose)] ml-0.5"
                  aria-label="删除标注"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </Card>

      {/* ==================== 2. 2×2 IN-PLACE TABBED BENTO GRID ==================== */}
      <div className="grid lg:grid-cols-2 gap-4 items-stretch">
        {/* -------------------- BENTO 1 (TOP-LEFT): PAGES MODULE -------------------- */}
        <Card padding="p-0" className="flex flex-col justify-between overflow-hidden">
          <div>
            <UnderlineTabs
              value={pageTab}
              onChange={setPageTab}
              options={[
                { value: 'visited', label: en ? 'Pages' : '受访页' },
                { value: 'entry', label: en ? 'Entry Pages' : '入口页' },
                { value: 'exit', label: en ? 'Exit Pages' : '退出页' },
                { value: 'directory', label: en ? 'Directories' : '内容目录' },
              ]}
              rightSlot={
                <span className="text-[11px] font-medium text-[var(--bz-ink-3)]">
                  {pageTab === 'entry'
                    ? en ? 'Entries · Share' : '入口次数 · 占比'
                    : pageTab === 'exit'
                      ? en ? 'Exits · Share' : '退出次数 · 占比'
                      : en ? 'Views · Share' : '查看次数 · 占比'}
                </span>
              }
            />

            <div className="px-3 py-2.5">
              <BreakdownBarList
                items={activePageList.map((p) => {
                  const val = getPageMetricVal(p);
                  const denom =
                    pageTab === 'entry' || pageTab === 'exit'
                      ? Math.max(totalSessions, 1)
                      : Math.max(totalPv, 1);
                  const pct = p.share ?? (val / denom) * 100;
                  const title =
                    pageTab !== 'directory'
                      ? cleanPageTitle(p.extra?.title, activeSite.name, activeSite.domain)
                      : undefined;
                  return {
                    key: p.key,
                    label: pageTab === 'directory' ? p.label : p.key,
                    subtitle: title,
                    mono: pageTab !== 'directory',
                    value: val,
                    share: pct,
                  };
                })}
                activeKey={filters.path}
                onSelect={(item) => {
                  if (pageTab === 'directory') {
                    setFilter('path', filters.path === item.key ? undefined : item.key);
                  } else {
                    setInspectedPath(item.key);
                  }
                }}
                emptyText={en ? 'No pageviews recorded' : '当前区间暂无页面访问记录'}
                maxItems={PAGE_MAX}
              />
            </div>
          </div>

          <div className="px-4 py-2.5 border-t border-[var(--bz-border)] bg-[var(--bz-surface-muted)]/35 flex items-center justify-between gap-2 text-[11.5px] text-[var(--bz-ink-3)] tabular-nums">
            <span>
              {restPagesCount > 0
                ? en
                  ? `+ ${restPagesCount} other pages (${formatNumber(restPagesSum)})`
                  : `其他 ${restPagesCount} 个页面：${formatNumber(restPagesSum)}`
                : en
                  ? `${activePageList.length} items`
                  : `共 ${activePageList.length} 项`}
            </span>
            <div className="flex items-center gap-3">
              <span>
                {en ? 'Total' : '合计'}{' '}
                <strong className="font-semibold text-[var(--bz-ink-2)]">
                  {formatNumber(
                    pageTab === 'entry' || pageTab === 'exit' ? totalSessions : totalPv,
                  )}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setPage('content')}
                className="font-medium text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)] inline-flex items-center gap-0.5"
              >
                {en ? 'All Pages' : '全部明细'}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </Card>

        {/* -------------------- BENTO 2 (TOP-RIGHT): SOURCES MODULE -------------------- */}
        <Card padding="p-0" className="flex flex-col justify-between overflow-hidden">
          <div>
            <UnderlineTabs
              value={sourceTab}
              onChange={setSourceTab}
              options={[
                { value: 'referrer', label: en ? 'Referrers' : '来路域名' },
                { value: 'channel', label: en ? 'Channels' : '渠道归因' },
                { value: 'engine', label: en ? 'Search' : '搜索引擎' },
                {
                  value: 'ai',
                  label: en ? 'AI Traffic' : 'AI 引流',
                  count: aiSources.length > 0 ? aiSources.reduce((a, b) => a + b.uv, 0) : undefined,
                },
              ]}
              rightSlot={
                <span className="text-[11px] font-medium text-[var(--bz-ink-3)]">
                  {en ? 'Visitors · Share' : '访客数 · 占比'}
                </span>
              }
            />

            <div className="px-3 py-2.5">
              <BreakdownBarList
                items={activeSourceList.map((s) => {
                  const isDirect = s.key === '(direct)' || s.key === '(直接访问)';
                  const isAi = s.extra?.channel === 'ai' || sourceTab === 'ai' || s.key === 'ai';
                  const displayLabel =
                    sourceTab === 'channel'
                      ? channelLabel(s.key, lang)
                      : isDirect
                        ? en
                          ? 'Direct / None'
                          : '直接输入网址访问'
                        : s.label;
                  const iconHost =
                    sourceTab === 'channel'
                      ? s.key === 'direct'
                        ? '(direct)'
                        : s.key
                      : String(s.extra?.host || s.key);
                  const sharePct =
                    s.uvShare ?? (totalUv > 0 ? Number(((s.uv / totalUv) * 100).toFixed(1)) : 0);

                  return {
                    key: s.key,
                    label: displayLabel,
                    icon: (
                      <ReferrerIcon
                        host={iconHost}
                        channel={String(s.extra?.channel || (sourceTab === 'channel' ? s.key : ''))}
                        size={15}
                      />
                    ),
                    badge:
                      isAi && sourceTab === 'referrer' ? (
                        <Badge tone="neutral">AI</Badge>
                      ) : undefined,
                    value: s.uv,
                    share: sharePct,
                  };
                })}
                activeKey={
                  sourceTab === 'channel'
                    ? filters.channel
                    : sourceTab === 'referrer'
                      ? filters.referrer
                      : undefined
                }
                onSelect={(item) => {
                  if (sourceTab === 'channel') {
                    setFilter('channel', filters.channel === item.key ? undefined : item.key);
                  } else if (sourceTab === 'referrer') {
                    setFilter('referrer', filters.referrer === item.key ? undefined : item.key);
                  } else if (sourceTab === 'ai') {
                    setFilter('channel', filters.channel === 'ai' ? undefined : 'ai');
                  } else if (sourceTab === 'engine') {
                    setFilter('channel', filters.channel === 'search' ? undefined : 'search');
                  }
                }}
                emptyText={
                  sourceTab === 'ai'
                    ? en
                      ? 'No AI assistant referrals in this range'
                      : '当前区间暂无 ChatGPT / Claude / Perplexity / Meta AI 引流记录'
                    : en
                      ? 'No referrer records'
                      : '当前区间暂无来源记录'
                }
                maxItems={SRC_MAX}
              />
            </div>
          </div>

          <div className="px-4 py-2.5 border-t border-[var(--bz-border)] bg-[var(--bz-surface-muted)]/35 flex items-center justify-between gap-2 text-[11.5px] text-[var(--bz-ink-3)] tabular-nums">
            <span>
              {restSrcCount > 0
                ? en
                  ? `+ ${restSrcCount} others (${formatNumber(restSrcUv)} UV)`
                  : `其他 ${restSrcCount} 个来源：${formatNumber(restSrcUv)} UV`
                : en
                  ? `${activeSourceList.length} sources`
                  : `共 ${activeSourceList.length} 个来源`}
            </span>
            <div className="flex items-center gap-3">
              <span>
                {en ? 'Total UV' : '总访客'}{' '}
                <strong className="font-semibold text-[var(--bz-ink-2)]">
                  {formatNumber(totalUv)}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setPage('acquisition')}
                className="font-medium text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)] inline-flex items-center gap-0.5"
              >
                {en ? 'Attribution' : '来源归因'}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </Card>

        {/* -------------------- BENTO 3 (BOTTOM-LEFT): GEOGRAPHY MODULE -------------------- */}
        <Card padding="p-0" className="flex flex-col justify-between overflow-hidden">
          <div>
            <UnderlineTabs
              value={geoTab}
              onChange={setGeoTab}
              options={[
                { value: 'china', label: en ? 'Provinces' : '国内省份' },
                { value: 'city', label: en ? 'Cities' : '热门城市' },
                { value: 'country', label: en ? 'Countries' : '国家与地区' },
              ]}
              rightSlot={
                <span className="text-[11px] font-medium text-[var(--bz-ink-3)]">
                  {en ? 'Visitors · Share' : '访客数 · 占比'}
                </span>
              }
            />

            {geoTab === 'china' ? (
              <div className="grid md:grid-cols-12 gap-2 items-center px-3 py-2.5">
                <div className="md:col-span-6">
                  <ChinaGeoMap
                    data={chinaProvinces.map((r) => ({ name: r.key, value: r.uv }))}
                    unitLabel={en ? 'Visitors (UV)' : '访客数'}
                    height={268}
                    onSelectRegion={(name) =>
                      setFilter('region', filters.region === name ? undefined : name)
                    }
                  />
                </div>
                <div className="md:col-span-6">
                  <BreakdownBarList
                    items={topChinaSlice.map((r, idx) => ({
                      key: r.key,
                      label: provinceLabel(r.key, lang),
                      icon: (
                        <span className="w-4 text-[10.5px] font-mono font-medium text-[var(--bz-ink-3)] tabular-nums text-right">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      ),
                      value: r.uv,
                      share: r.uvShare ?? (totalUv > 0 ? (r.uv / totalUv) * 100 : 0),
                    }))}
                    activeKey={filters.region}
                    onSelect={(item) =>
                      setFilter('region', filters.region === item.key ? undefined : item.key)
                    }
                    emptyText={en ? 'No domestic province visits' : '暂无国内省份访问记录'}
                    maxItems={9}
                  />
                </div>
              </div>
            ) : geoTab === 'city' ? (
              <div className="px-3 py-2.5">
                <BreakdownBarList
                  items={cities.map((c) => ({
                    key: c.key,
                    label: c.label,
                    subtitle:
                      c.extra?.region && c.extra.region !== 'Unknown' && c.extra.region !== c.label
                        ? provinceLabel(String(c.extra.region), lang)
                        : undefined,
                    icon: <CountryFlag code={String(c.extra?.country || 'CN')} size={15} />,
                    value: c.uv,
                    share: c.uvShare ?? (totalUv > 0 ? (c.uv / totalUv) * 100 : 0),
                  }))}
                  activeKey={filters.city}
                  onSelect={(item) =>
                    setFilter('city', filters.city === item.key ? undefined : item.key)
                  }
                  emptyText={en ? 'No city records' : '暂无城市访问记录'}
                  maxItems={9}
                />
              </div>
            ) : (
              <div className="px-3 py-2.5">
                <BreakdownBarList
                  items={sortedCountries.map((c) => ({
                    key: c.key,
                    label: countryLabel(c.key, lang),
                    icon: <CountryFlag code={c.key} size={16} />,
                    value: c.uv,
                    share: c.uvShare ?? (totalUv > 0 ? (c.uv / totalUv) * 100 : 0),
                  }))}
                  activeKey={filters.country}
                  onSelect={(item) =>
                    setFilter('country', filters.country === item.key ? undefined : item.key)
                  }
                  emptyText={en ? 'No country records' : '暂无国家与地区记录'}
                  maxItems={9}
                />
              </div>
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-[var(--bz-border)] bg-[var(--bz-surface-muted)]/35 flex items-center justify-between gap-2 text-[11.5px] text-[var(--bz-ink-3)] tabular-nums">
            <span className="truncate">
              {geoTab === 'china' && (restChinaUv > 0 || nonChinaUv > 0)
                ? [
                    restChinaUv > 0 ? `${en ? 'Other CN' : '其他省份'} ${formatNumber(restChinaUv)}` : '',
                    nonChinaUv > 0 ? `${en ? 'Global' : '海外/其他'} ${formatNumber(nonChinaUv)}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : en
                  ? `${sortedCountries.length} countries/regions`
                  : `覆盖 ${sortedCountries.length} 个国家/地区`}
            </span>
            <div className="flex items-center gap-3 shrink-0">
              <span>
                {en ? 'Total UV' : '总访客'}{' '}
                <strong className="font-semibold text-[var(--bz-ink-2)]">
                  {formatNumber(totalUv)}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setPage('audience')}
                className="font-medium text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)] inline-flex items-center gap-0.5"
              >
                {en ? 'Geography' : '地域详情'}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </Card>

        {/* -------------------- BENTO 4 (BOTTOM-RIGHT): ENVIRONMENT & VISITORS -------------------- */}
        <Card padding="p-0" className="flex flex-col justify-between overflow-hidden">
          <div>
            <UnderlineTabs
              value={techTab}
              onChange={setTechTab}
              options={[
                { value: 'browser', label: en ? 'Browsers' : '浏览器' },
                { value: 'device', label: en ? 'Devices' : '终端类型' },
                { value: 'os', label: en ? 'OS' : '操作系统' },
                { value: 'visitor', label: en ? 'New vs Returning' : '新老访客' },
              ]}
              rightSlot={
                <span className="text-[11px] font-medium text-[var(--bz-ink-3)]">
                  {en ? 'Visitors · Share' : '访客数 · 占比'}
                </span>
              }
            />

            <div className="px-3 py-2.5">
              {techTab === 'browser' && (
                <BreakdownBarList
                  items={browsers.map((b) => ({
                    key: b.key,
                    label: b.label,
                    icon: <BrowserIcon name={b.key} size={15} />,
                    value: b.uv,
                    share: b.uvShare ?? (totalUv > 0 ? (b.uv / totalUv) * 100 : 0),
                  }))}
                  activeKey={filters.browser}
                  onSelect={(item) =>
                    setFilter('browser', filters.browser === item.key ? undefined : item.key)
                  }
                  maxItems={9}
                />
              )}

              {techTab === 'device' && (
                <BreakdownBarList
                  items={devices.map((d) => ({
                    key: d.key,
                    label: deviceLabel(d.key, lang),
                    icon: <DeviceIcon type={d.key} size={15} className="text-[var(--bz-ink-2)]" />,
                    value: d.uv,
                    share: d.uvShare ?? (totalUv > 0 ? (d.uv / totalUv) * 100 : 0),
                  }))}
                  activeKey={filters.device}
                  onSelect={(item) =>
                    setFilter('device', filters.device === item.key ? undefined : item.key)
                  }
                  maxItems={9}
                />
              )}

              {techTab === 'os' && (
                <BreakdownBarList
                  items={osList.map((o) => ({
                    key: o.key,
                    label: o.label,
                    icon: <OsIcon name={o.key} size={15} />,
                    value: o.uv,
                    share: o.uvShare ?? (totalUv > 0 ? (o.uv / totalUv) * 100 : 0),
                  }))}
                  activeKey={filters.os}
                  onSelect={(item) =>
                    setFilter('os', filters.os === item.key ? undefined : item.key)
                  }
                  maxItems={9}
                />
              )}

              {techTab === 'visitor' && (
                <div className="space-y-3 py-1">
                  <BreakdownBarList
                    items={[
                      {
                        key: 'new',
                        label: en ? 'First-Time Visitors' : '首次到访新客',
                        icon: <UserPlus className="w-[15px] h-[15px] text-[var(--bz-accent)]" />,
                        value: newUv,
                        share: newShare,
                      },
                      {
                        key: 'returning',
                        label: en ? 'Returning Visitors' : '回访老访客',
                        icon: <UserCheck className="w-[15px] h-[15px] text-[var(--bz-ink-2)]" />,
                        value: returningUv,
                        share: returningShare,
                      },
                    ]}
                    activeKey={filters.visitorType}
                    onSelect={(item) =>
                      setFilter(
                        'visitorType',
                        filters.visitorType === item.key
                          ? undefined
                          : (item.key as 'new' | 'returning'),
                      )
                    }
                  />

                  {/* Segmented ratio strip + previous period comparison */}
                  <div className="px-2 pt-2 space-y-2">
                    <div className="h-2 rounded-full bg-[var(--bz-surface-muted)] overflow-hidden flex">
                      <div
                        className="h-full bg-[var(--bz-accent)] transition-all duration-400"
                        style={{ width: `${newShare}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 pt-1 tabular-nums text-xs">
                      <div className="rounded-[8px] border border-[var(--bz-border)] p-3 bg-[var(--bz-surface-muted)]/30">
                        <div className="text-[11px] text-[var(--bz-ink-3)]">
                          {en ? 'New Visitor Share' : '新访客占比'}
                        </div>
                        <div className="text-base font-semibold text-[var(--bz-ink)] mt-0.5">
                          {newShare.toFixed(1)}%
                        </div>
                        <div className="text-[11px] text-[var(--bz-ink-3)] mt-0.5">
                          {preset === 'today'
                            ? `昨日 ${formatNumber(yesterdayRow.newVisitors ?? 0)} 人`
                            : `上期 ${formatNumber(data.previousTotals?.newVisitors ?? 0)} 人`}
                        </div>
                      </div>
                      <div className="rounded-[8px] border border-[var(--bz-border)] p-3 bg-[var(--bz-surface-muted)]/30">
                        <div className="text-[11px] text-[var(--bz-ink-3)]">
                          {en ? 'Returning Share' : '回访老客占比'}
                        </div>
                        <div className="text-base font-semibold text-[var(--bz-ink)] mt-0.5">
                          {returningShare.toFixed(1)}%
                        </div>
                        <div className="text-[11px] text-[var(--bz-ink-3)] mt-0.5">
                          {preset === 'today'
                            ? `昨日 ${formatNumber(yesterdayRow.returningVisitors ?? 0)} 人`
                            : `上期 ${formatNumber(data.previousTotals?.returningVisitors ?? 0)} 人`}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="px-4 py-2.5 border-t border-[var(--bz-border)] bg-[var(--bz-surface-muted)]/35 flex items-center justify-between gap-2 text-[11.5px] text-[var(--bz-ink-3)] tabular-nums">
            <span className="truncate">
              {en ? 'Desktop' : '电脑端'}{' '}
              <strong className="font-semibold text-[var(--bz-ink-2)]">{formatNumber(desktopUv)}</strong>
              {' · '}
              {en ? 'Mobile' : '移动端'}{' '}
              <strong className="font-semibold text-[var(--bz-ink-2)]">{formatNumber(mobileUv)}</strong>
              {otherUv > 0 ? ` · ${en ? 'Other' : '其他'} ${formatNumber(otherUv)}` : ''}
            </span>
            <button
              type="button"
              onClick={() => setPage('audience')}
              className="font-medium text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)] inline-flex items-center gap-0.5 shrink-0"
            >
              {en ? 'Tech Specs' : '终端详情'}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </Card>
      </div>

      {/* ==================== 3. COMPACT INSIGHTS & GOALS ==================== */}
      {data.insights.length > 0 && (
        <div
          className="grid gap-3"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}
        >
          {data.insights.map((ins) => (
            <button
              key={ins.id}
              type="button"
              onClick={() => {
                if (ins.targetPage) setPage(ins.targetPage as never);
              }}
              className="bz-card p-3.5 text-left hover:bg-[var(--bz-surface-hover)] transition-colors flex flex-col justify-between gap-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--bz-ink-3)]">
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{
                      background:
                        ins.tone === 'positive'
                          ? 'var(--bz-teal)'
                          : ins.tone === 'warning'
                            ? 'var(--bz-amber)'
                            : 'var(--bz-accent)',
                    }}
                  />
                  {ins.tone === 'positive'
                    ? en ? 'Growth Signal' : '增长信号'
                    : ins.tone === 'warning'
                      ? en ? 'Attention' : '值得关注'
                      : en ? 'Traffic Signal' : '流量特征'}
                </span>
                {ins.metric && (
                  <span className="text-xs font-semibold tabular-nums text-[var(--bz-ink)]">
                    {ins.metric}
                  </span>
                )}
              </div>
              <div className="text-[13px] font-semibold text-[var(--bz-ink)] leading-snug">
                {ins.title}
              </div>
              <p className="text-[12px] text-[var(--bz-ink-2)] leading-relaxed line-clamp-2">
                {ins.detail}
              </p>
            </button>
          ))}
        </div>
      )}

      {data.goals.length > 0 && (
        <Card>
          <CardHeader
            title={en ? 'Conversion Goals' : '核心转化目标'}
            subtitle={en ? 'Completed within selected timeframe' : '当前区间内已触发的业务目标'}
            action={
              <button
                type="button"
                onClick={() => setPage('behavior')}
                className="text-xs font-medium text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)] inline-flex items-center gap-0.5"
              >
                {en ? 'Funnels & Retention' : '漏斗与留存'}
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.goals.map((g) => (
              <div
                key={g.id}
                className="rounded-[8px] border border-[var(--bz-border)] p-3.5 flex items-center justify-between gap-3 bg-[var(--bz-surface-muted)]/30"
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[var(--bz-ink)] truncate">
                    {g.name}
                  </div>
                  <div className="text-[11.5px] text-[var(--bz-ink-3)] mt-0.5 font-mono truncate">
                    {g.type === 'event' ? `event: ${g.matchValue}` : `path: ${g.matchValue}`}
                  </div>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-base font-semibold text-[var(--bz-ink)]">
                    {formatNumber(g.conversions)}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--bz-teal)]">
                    {g.conversionRate}% {en ? 'CVR' : '转化率'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Add Milestone Annotation Modal */}
      <Modal
        open={noteModal}
        onClose={() => setNoteModal(false)}
        title={en ? 'Add Timeline Milestone' : '添加趋势图里程碑标注'}
      >
        <form onSubmit={handleAddAnnotation} className="space-y-4">
          <p className="text-xs text-[var(--bz-ink-2)]">
            {en
              ? 'Pin releases, launches, or incidents directly onto your trend curve.'
              : '记录版本发布、文章推广或服务器变更时间点，直接标记在趋势曲线上方便复盘。'}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-[var(--bz-ink-2)]">{en ? 'Date' : '标注日期'}</span>
              <input
                type="date"
                required
                value={noteDate}
                onChange={(e) => setNoteDate(e.target.value)}
                className="bz-input"
              />
            </label>
            <div className="block space-y-1 text-xs">
              <span className="font-medium text-[var(--bz-ink-2)]">{en ? 'Category' : '标注类型'}</span>
              <Select
                value={noteCategory}
                onChange={(v) => setNoteCategory(v)}
                ariaLabel="标注类型"
                options={[
                  { value: 'release', label: en ? 'Release / Update' : '版本发布 / 改版' },
                  { value: 'campaign', label: en ? 'Marketing / PR' : '推广投放 / 推荐' },
                  { value: 'incident', label: en ? 'Incident' : '异常 / 维护' },
                  { value: 'note', label: en ? 'General Note' : '普通备忘' },
                ]}
              />
            </div>
          </div>
          <label className="block space-y-1 text-xs">
            <span className="font-medium text-[var(--bz-ink-2)]">{en ? 'Title' : '事件说明'}</span>
            <input
              required
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder={en ? 'e.g. Launched AI Daily Roundup #12' : '例如：发布 12 月 AI 羊毛日报合集'}
              className="bz-input"
              maxLength={80}
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setNoteModal(false)} className="bz-btn-ghost text-xs">
              {en ? 'Cancel' : '取消'}
            </button>
            <button type="submit" disabled={savingNote} className="bz-btn-primary text-xs">
              {savingNote ? (en ? 'Saving…' : '保存中…') : en ? 'Save Milestone' : '保存标注'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
