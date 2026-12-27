import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart2,
  BookmarkPlus,
  ChevronRight,
  Clock,
  Compass,
  DoorOpen,
  Eye,
  FileText,
  Globe2,
  Laptop,
  LineChart,
  Monitor,
  MousePointerClick,
  Network,
  Smartphone,
  Sparkles,
  Tablet,
  Target,
  TrendingDown,
  UserCheck,
  UserPlus,
  Users,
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
  KpiCard,
  LoadingSkeleton,
  Modal,
  SegmentedTabs,
  Select,
} from '@/components/ui/Primitives';
import { ChinaGeoMap, DonutChart, TrendAreaChart } from '@/components/charts/EChart';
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
  | 'pv'
  | 'uv'
  | 'newVisitors'
  | 'sessions'
  | 'bounceRate'
  | 'avgDuration';

function ForecastIndicator({ forecast, yesterday }: { forecast: number; yesterday: number }) {
  if (!yesterday || forecast === yesterday) return null;
  const up = forecast > yesterday;
  return (
    <span
      className="inline-flex items-center justify-center w-4 h-4 rounded-full ml-1 align-middle"
      style={{
        background: up ? 'var(--bz-teal-soft)' : 'var(--bz-amber-soft, rgba(245,158,11,0.14))',
        color: up ? 'var(--bz-teal)' : 'var(--bz-teal)',
      }}
      title={up ? '预计高于昨日全天' : '预计低于昨日全天'}
    >
      {up ? <ArrowUp className="w-2.5 h-2.5" /> : <ArrowDown className="w-2.5 h-2.5" />}
    </span>
  );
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
    t,
    notify,
  } = useApp();
  const en = lang === 'en';

  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [metric, setMetric] = useState<MetricKey>('uniqueIps');
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const [sourceView, setSourceView] = useState<'domain' | 'channel'>('domain');
  const [geoView, setGeoView] = useState<'china' | 'country'>('china');
  const [techView, setTechView] = useState<'device' | 'browser' | 'os'>('device');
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
      notify(en ? 'Milestone annotation added' : '里程碑标注已添加到趋势图', 'success');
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
    notify(en ? 'Annotation removed' : '已移除标注', 'info');
    triggerRefresh();
  }

  if (loading && !data) {
    return (
      <div className="space-y-5">
        <div className="grid lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-3">
            <LoadingSkeleton rows={3} />
          </Card>
          <Card className="lg:col-span-9">
            <LoadingSkeleton rows={3} />
          </Card>
        </div>
        <Card>
          <LoadingSkeleton rows={5} />
        </Card>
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
    uniqueIps: en ? 'Unique IPs' : 'IP数',
    pv: en ? 'Pageviews (PV)' : '浏览量(PV)',
    uv: en ? 'Visitors (UV)' : '访客数(UV)',
    newVisitors: en ? 'New Visitors' : '新访客数',
    sessions: en ? 'Sessions' : '会话数',
    bounceRate: en ? 'Bounce Rate' : '跳出率',
    avgDuration: en ? 'Avg. Duration' : '平均访问时长',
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
  const newUv = Math.max(0, data.totals.newVisitors);
  const returningUv = Math.max(0, data.totals.returningVisitors);
  const newShare = totalUv > 0 ? (newUv / totalUv) * 100 : 0;
  const returningShare = totalUv > 0 ? (returningUv / totalUv) * 100 : 0;

  const yestNewUv = yesterdayRow.newVisitors ?? 0;
  const yestRetUv = yesterdayRow.returningVisitors ?? 0;
  const maxVisitorBar = Math.max(newUv, returningUv, yestNewUv, yestRetUv, 1);

  const techList: BreakdownItem[] = (
    techView === 'browser'
      ? data.browsers
      : techView === 'os'
        ? data.operatingSystems
        : data.devices
  )
    .slice()
    .sort((a, b) => b.uv - a.uv || b.pv - a.pv);

  const desktopUv = data.devices.find((d) => d.key === 'desktop')?.uv ?? 0;
  const mobileUv = data.devices.find((d) => d.key === 'mobile')?.uv ?? 0;
  const otherUv = data.devices
    .filter((d) => d.key !== 'desktop' && d.key !== 'mobile')
    .reduce((acc, d) => acc + d.uv, 0);

  const referrers = data.topReferrers ?? [];
  const entryPages = data.entryPages ?? [];
  const hasActiveFilters = Object.keys(filters).length > 0;

  const top10RefItems = referrers.slice(0, 10);
  const restRefCount = Math.max(0, referrers.length - 10);
  const restRefUv = referrers.slice(10).reduce((acc, r) => acc + r.uv, 0);

  const top10PageItems = data.topPages.slice(0, 10);
  const restPageCount = Math.max(0, data.topPages.length - 10);
  const restPagePv = data.topPages.slice(10).reduce((acc, p) => acc + p.pv, 0);

  const top10EntryItems = entryPages.slice(0, 10);
  const restEntryCount = Math.max(0, entryPages.length - 10);
  const restEntrySum = entryPages.slice(10).reduce((acc, p) => acc + (p.entries ?? p.sessions), 0);

  const top10ChinaProvinces = chinaProvinces.slice(0, 10);
  const restChinaProvincesUv = chinaProvinces.slice(10).reduce((acc, r) => acc + r.uv, 0);
  const nonChinaUv = Math.max(
    0,
    totalUv - chinaProvinces.reduce((acc, r) => acc + r.uv, 0),
  );

  return (
    <div className="space-y-5">
      {/* Row 1: 51.LA-Aligned Live 15m Active Card + 4x6 Visit Overview Matrix */}
      <div className="grid lg:grid-cols-12 gap-4 items-stretch">
        <Card className="lg:col-span-3 flex flex-col justify-between relative overflow-hidden">
          <div
            className="pointer-events-none absolute -right-8 -bottom-8 w-32 h-32 rounded-full opacity-45"
            style={{
              background: 'radial-gradient(circle, var(--bz-accent-soft) 0%, transparent 72%)',
            }}
          />
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--bz-ink-2)]">
              <span className="bz-live-dot" />
              {en ? 'Active in Last 15m' : '最近 15 分钟活跃访客数'}
            </span>
          </div>

          <div className="my-3 text-center">
            <div className="text-4xl font-bold tracking-tight tabular-nums text-[var(--bz-ink)]">
              <AnimatedNumber value={data.activeVisitors} formatter={formatNumber} />
            </div>
            <button
              type="button"
              onClick={() => setPage('realtime')}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-[var(--bz-accent)] hover:underline"
            >
              {en ? 'View Realtime' : '查看实时'}
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="pt-2.5 border-t border-[var(--bz-border)] flex items-center justify-between text-[11px] text-[var(--bz-ink-3)] tabular-nums">
            <span>{en ? 'Today elapsed' : '今日进度'}</span>
            <span className="font-semibold text-[var(--bz-ink-2)]">{pulse?.progressPercent ?? 0}%</span>
          </div>
        </Card>

        <Card className="lg:col-span-9 overflow-x-auto" padding="p-4 sm:p-5">
          <table className="w-full min-w-[640px] text-left border-collapse tabular-nums">
            <thead>
              <tr className="text-xs text-[var(--bz-ink-3)] border-b border-[var(--bz-border)]">
                <th className="pb-2.5 pr-3 font-medium w-24">{en ? 'Period' : '访问概况'}</th>
                {(
                  [
                    ['uniqueIps', en ? 'Unique IPs' : 'IP数'],
                    ['pv', en ? 'Pageviews (PV)' : '浏览量(PV)'],
                    ['uv', en ? 'Visitors (UV)' : '访客数(UV)'],
                    ['sessions', en ? 'Sessions' : '会话数'],
                    ['bounceRate', en ? 'Bounce Rate' : '跳出率'],
                    ['avgDuration', en ? 'Avg. Duration' : '平均访问时长'],
                  ] as Array<[MetricKey, string]>
                ).map(([key, label]) => (
                  <th key={key} className="pb-2.5 px-2.5 font-medium">
                    <button
                      type="button"
                      onClick={() => setMetric(key)}
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 -ml-1.5 transition-colors ${
                        metric === key
                          ? 'text-[var(--bz-accent)] bg-[var(--bz-accent-soft)] font-semibold'
                          : 'hover:text-[var(--bz-ink)]'
                      }`}
                    >
                      {label}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--bz-border)]/60 text-[13px]">
              {/* 今日 */}
              <tr>
                <td className="py-2.5 pr-3 text-xs font-semibold text-[var(--bz-ink-2)]">
                  {en ? 'Today' : '今日'}
                </td>
                <td className="py-2.5 px-2.5 text-lg font-bold text-[var(--bz-ink)]">
                  <AnimatedNumber value={todayRow.ip} formatter={formatNumber} />
                </td>
                <td className="py-2.5 px-2.5 text-lg font-bold text-[var(--bz-ink)]">
                  <AnimatedNumber value={todayRow.pv} formatter={formatNumber} />
                </td>
                <td className="py-2.5 px-2.5 text-lg font-bold text-[var(--bz-ink)]">
                  <AnimatedNumber value={todayRow.uv} formatter={formatNumber} />
                </td>
                <td className="py-2.5 px-2.5 text-lg font-bold text-[var(--bz-ink)]">
                  <AnimatedNumber value={todayRow.sessions} formatter={formatNumber} />
                </td>
                <td className="py-2.5 px-2.5 text-lg font-bold text-[var(--bz-ink)]">
                  {formatPercent(todayRow.bounceRate)}
                </td>
                <td className="py-2.5 px-2.5 text-lg font-bold text-[var(--bz-ink)]">
                  {formatDurationClock(todayRow.avgDuration)}
                </td>
              </tr>

              {/* 昨日 */}
              <tr className="text-[var(--bz-ink-2)]">
                <td className="py-2 pr-3 text-xs font-medium text-[var(--bz-ink-3)]">
                  {en ? 'Yesterday' : '昨日'}
                </td>
                <td className="py-2 px-2.5 font-medium">{formatNumber(yesterdayRow.ip)}</td>
                <td className="py-2 px-2.5 font-medium">{formatNumber(yesterdayRow.pv)}</td>
                <td className="py-2 px-2.5 font-medium">{formatNumber(yesterdayRow.uv)}</td>
                <td className="py-2 px-2.5 font-medium">{formatNumber(yesterdayRow.sessions)}</td>
                <td className="py-2 px-2.5 font-medium">{formatPercent(yesterdayRow.bounceRate)}</td>
                <td className="py-2 px-2.5 font-medium">{formatDurationClock(yesterdayRow.avgDuration)}</td>
              </tr>

              {/* 预计今日 */}
              <tr className="text-[var(--bz-ink-2)]">
                <td className="py-2 pr-3 text-xs font-medium text-[var(--bz-ink-3)]">
                  {en ? 'Forecast' : '预计今日'}
                </td>
                <td className="py-2 px-2.5 font-medium">
                  {formatNumber(forecastRow.ip)}
                  <ForecastIndicator forecast={forecastRow.ip} yesterday={yesterdayRow.ip} />
                </td>
                <td className="py-2 px-2.5 font-medium">
                  {formatNumber(forecastRow.pv)}
                  <ForecastIndicator forecast={forecastRow.pv} yesterday={yesterdayRow.pv} />
                </td>
                <td className="py-2 px-2.5 font-medium">
                  {formatNumber(forecastRow.uv)}
                  <ForecastIndicator forecast={forecastRow.uv} yesterday={yesterdayRow.uv} />
                </td>
                <td className="py-2 px-2.5 font-medium">
                  {formatNumber(forecastRow.sessions)}
                  <ForecastIndicator forecast={forecastRow.sessions} yesterday={yesterdayRow.sessions} />
                </td>
                <td className="py-2 px-2.5 text-[var(--bz-ink-3)]">—</td>
                <td className="py-2 px-2.5 text-[var(--bz-ink-3)]">—</td>
              </tr>

              {/* 昨日此时 */}
              <tr className="text-[var(--bz-ink-2)]">
                <td className="py-2 pr-3 text-xs font-medium text-[var(--bz-ink-3)]">
                  {en ? 'Yest. Now' : '昨日此时'}
                </td>
                <td className="py-2 px-2.5 font-medium">{formatNumber(ySameRow.ip)}</td>
                <td className="py-2 px-2.5 font-medium">{formatNumber(ySameRow.pv)}</td>
                <td className="py-2 px-2.5 font-medium">{formatNumber(ySameRow.uv)}</td>
                <td className="py-2 px-2.5 font-medium">{formatNumber(ySameRow.sessions)}</td>
                <td className="py-2 px-2.5 text-[var(--bz-ink-3)]">—</td>
                <td className="py-2 px-2.5 text-[var(--bz-ink-3)]">—</td>
              </tr>
            </tbody>
          </table>
        </Card>
      </div>

      {/* Active Filter Scope Banner when cross-filtering is applied */}
      {hasActiveFilters && (
        <div
          className="rounded-xl px-4 py-2.5 border flex items-center justify-between gap-3 text-xs"
          style={{
            background: 'var(--bz-accent-soft)',
            borderColor: 'color-mix(in srgb, var(--bz-accent) 30%, transparent)',
          }}
        >
          <span className="text-[var(--bz-ink)] font-medium">
            {en
              ? 'Cross-filter is active: all cards on this page reflect only matching visits.'
              : '当前已启用交叉筛选：上方概况与下方来路、受访页、地域均仅统计符合筛选条件的访问。'}
          </span>
          <button
            type="button"
            onClick={clearFilters}
            className="shrink-0 font-semibold text-[var(--bz-accent)] hover:underline"
          >
            {en ? 'Show All Site Traffic' : '恢复全站完整数据'}
          </button>
        </div>
      )}

      {/* Multi-day Range KPI Cards when viewing non-Today ranges (7d / 30d / 90d / yesterday / custom) */}
      {preset !== 'today' && (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          <KpiCard
            label={en ? 'Unique IPs' : 'IP数'}
            value={formatNumber(data.totals.uniqueIps)}
            numericValue={data.totals.uniqueIps}
            valueFormatter={(n) => formatNumber(Math.round(n))}
            delta={data.delta?.uniqueIps}
            sparkline={data.series.map((p) => p.uniqueIps)}
            active={metric === 'uniqueIps'}
            onClick={() => setMetric('uniqueIps')}
            icon={<Network className="w-4 h-4" />}
          />
          <KpiCard
            label={t('pv')}
            value={formatNumber(data.totals.pv)}
            numericValue={data.totals.pv}
            valueFormatter={(n) => formatNumber(Math.round(n))}
            delta={data.delta?.pv}
            sparkline={data.series.map((p) => p.pv)}
            active={metric === 'pv'}
            onClick={() => setMetric('pv')}
            icon={<Eye className="w-4 h-4" />}
          />
          <KpiCard
            label={t('uv')}
            value={formatNumber(data.totals.uv)}
            numericValue={data.totals.uv}
            valueFormatter={(n) => formatNumber(Math.round(n))}
            delta={data.delta?.uv}
            sparkline={data.series.map((p) => p.uv)}
            active={metric === 'uv'}
            onClick={() => setMetric('uv')}
            icon={<Users className="w-4 h-4" />}
          />
          <KpiCard
            label={t('sessions')}
            value={formatNumber(data.totals.sessions)}
            numericValue={data.totals.sessions}
            valueFormatter={(n) => formatNumber(Math.round(n))}
            delta={data.delta?.sessions}
            sparkline={data.series.map((p) => p.sessions)}
            active={metric === 'sessions'}
            onClick={() => setMetric('sessions')}
            icon={<MousePointerClick className="w-4 h-4" />}
          />
          <KpiCard
            label={t('bounceRate')}
            value={formatPercent(data.totals.bounceRate)}
            numericValue={data.totals.bounceRate}
            valueFormatter={(n) => formatPercent(n)}
            delta={data.delta?.bounceRate}
            invertDelta
            sparkline={data.series.map((p) => Math.round(p.bounceRate * 100))}
            active={metric === 'bounceRate'}
            onClick={() => setMetric('bounceRate')}
            icon={<TrendingDown className="w-4 h-4" />}
          />
          <KpiCard
            label={t('avgDuration')}
            value={formatDurationClock(data.totals.avgDuration)}
            numericValue={data.totals.avgDuration}
            valueFormatter={(n) => formatDurationClock(Math.round(n))}
            delta={data.delta?.avgDuration}
            sparkline={data.series.map((p) => p.avgDuration)}
            active={metric === 'avgDuration'}
            onClick={() => setMetric('avgDuration')}
            icon={<Clock className="w-4 h-4" />}
          />
        </div>
      )}

      {/* Row 2: Trend Analysis + New vs Returning Visitors (51.LA Layout Alignment) */}
      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        <Card className="lg:col-span-8 xl:col-span-9 flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-[15.5px] font-semibold text-[var(--bz-ink)]">
                  {en ? 'Trend Analysis' : '趋势分析'}
                </h2>
                <span className="text-xs text-[var(--bz-ink-3)] tabular-nums">
                  {from === to ? from : `${from} → ${to}`}
                </span>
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
                    className="bz-pop-enter inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border border-[var(--bz-accent)]/35 bg-[var(--bz-accent-soft)] text-[var(--bz-accent)] hover:opacity-85 transition-opacity"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    {en
                      ? `Back to ${zoomOrigin.from.slice(5)} → ${zoomOrigin.to.slice(5)}`
                      : `返回 ${zoomOrigin.from.slice(5)} → ${zoomOrigin.to.slice(5)}`}
                  </button>
                )}
              </div>

              <div className="flex items-center flex-wrap gap-2">
                <div
                  className="inline-flex items-center rounded-lg p-0.5 border border-[var(--bz-border)]"
                  style={{ background: 'var(--bz-surface-muted)' }}
                >
                  <button
                    type="button"
                    onClick={() => setChartType('area')}
                    className={`p-1.5 rounded-md transition-all ${
                      chartType === 'area'
                        ? 'bg-[var(--bz-surface)] text-[var(--bz-accent)] shadow-xs'
                        : 'text-[var(--bz-ink-3)]'
                    }`}
                    title={en ? 'Area chart' : '面积折线图'}
                  >
                    <LineChart className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartType('bar')}
                    className={`p-1.5 rounded-md transition-all ${
                      chartType === 'bar'
                        ? 'bg-[var(--bz-surface)] text-[var(--bz-accent)] shadow-xs'
                        : 'text-[var(--bz-ink-3)]'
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
                  className="bz-btn-secondary py-1 px-2.5 text-xs"
                >
                  <BookmarkPlus className="w-3.5 h-3.5 text-[var(--bz-accent)]" />
                  {en ? 'Milestone' : '标注'}
                </button>

                <button
                  type="button"
                  onClick={() => setPage('ai')}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-opacity hover:opacity-90"
                  style={{ background: 'var(--bz-accent-soft)', color: 'var(--bz-accent)' }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {en ? 'AI' : '问白泽 AI'}
                </button>

                <button
                  type="button"
                  onClick={() => setPage('traffic')}
                  className="bz-btn-ghost text-xs text-[var(--bz-ink-3)] hover:text-[var(--bz-accent)]"
                >
                  {en ? 'Details' : '详情'} <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Metric Granularity Tabs matching 51.LA: IP数 | 浏览量(PV) | 访客数(UV) | 新访客数 | 会话数 | 跳出率 | 时长 */}
            <div className="flex items-center flex-wrap gap-1 mb-3 p-1 rounded-xl bg-[var(--bz-surface-muted)] border border-[var(--bz-border)]/70 w-fit">
              {(
                [
                  ['uniqueIps', en ? 'IPs' : 'IP数'],
                  ['pv', en ? 'Pageviews(PV)' : '浏览量(PV)'],
                  ['uv', en ? 'Visitors(UV)' : '访客数(UV)'],
                  ['newVisitors', en ? 'New Visitors' : '新访客数'],
                  ['sessions', en ? 'Sessions' : '会话数'],
                  ['bounceRate', en ? 'Bounce Rate' : '跳出率'],
                  ['avgDuration', en ? 'Duration' : '平均时长'],
                ] as Array<[MetricKey, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMetric(key)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                    metric === key
                      ? 'bg-[var(--bz-surface)] text-[var(--bz-accent)] font-semibold shadow-xs'
                      : 'text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <TrendAreaChart
              labels={data.series.map((p) =>
                data.granularity === 'hour' && isSingleDay
                  ? p.label.split(' ')[1]?.slice(0, 2) ?? p.label
                  : p.label,
              )}
              values={seriesValues}
              previousValues={prevSeriesValues}
              seriesName={currentSeriesLabel}
              previousName={previousSeriesLabel}
              showLegend={Boolean(compare && prevSeriesValues?.length)}
              chartType={chartType}
              annotations={data.annotations}
              height={275}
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
                            ? `Zoomed into ${targetBucket} (24-hour breakdown)`
                            : `已下钻至 ${targetBucket} 当日 24 小时明细`,
                          'info',
                        );
                      }
                    }
                  : undefined
              }
            />
          </div>

          {data.annotations && data.annotations.length > 0 && (
            <div className="mt-3 pt-3 border-t border-[var(--bz-border)] flex items-center flex-wrap gap-2">
              <span className="text-[11px] font-semibold text-[var(--bz-ink-3)]">
                {en ? 'Milestones:' : '📌 区间里程碑：'}
              </span>
              {data.annotations.map((note) => (
                <span
                  key={note.id}
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium border border-[var(--bz-border)]"
                  style={{ background: 'var(--bz-surface-hover)' }}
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

        {/* New vs Returning Visitors Card (51.LA 新老访客) */}
        <Card className="lg:col-span-4 xl:col-span-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <span
                  className="w-7 h-7 rounded-lg flex items-center justify-center"
                  style={{ background: 'var(--bz-teal-soft)', color: 'var(--bz-teal)' }}
                >
                  <Users className="w-4 h-4" />
                </span>
                <h3 className="text-[15px] font-semibold text-[var(--bz-ink)]">
                  {en ? 'New vs Returning' : '新老访客'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPage('audience')}
                className="bz-btn-ghost text-xs text-[var(--bz-ink-3)] hover:text-[var(--bz-accent)]"
              >
                {en ? 'Details' : '详情'} <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-4 text-[11px] text-[var(--bz-ink-2)] mb-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[var(--bz-accent)]" />
                {en ? 'New' : '新访客'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#f59e0b]" />
                {en ? 'Returning' : '老访客'}
              </span>
            </div>

            {/* Visual Grouped Column Comparison (Current vs Yesterday) */}
            <div className="h-44 px-3 pt-4 pb-2 rounded-xl border border-[var(--bz-border)]/60 bg-[var(--bz-surface-muted)]/45 flex items-end justify-around gap-4">
              <div className="flex flex-col items-center gap-2 flex-1">
                <div className="w-full h-32 flex items-end justify-center gap-2">
                  <div
                    className="w-7 rounded-t-lg transition-all duration-500"
                    style={{
                      height: `${Math.max(8, (newUv / maxVisitorBar) * 100)}%`,
                      background: 'linear-gradient(180deg, #38bdf8 0%, var(--bz-accent) 100%)',
                    }}
                    title={`${en ? 'New' : '新访客'}: ${newUv}`}
                  />
                  <div
                    className="w-7 rounded-t-lg transition-all duration-500"
                    style={{
                      height: `${Math.max(6, (returningUv / maxVisitorBar) * 100)}%`,
                      background: 'linear-gradient(180deg, #fbbf24 0%, #f59e0b 100%)',
                    }}
                    title={`${en ? 'Returning' : '老访客'}: ${returningUv}`}
                  />
                </div>
                <span className="text-[11px] font-medium text-[var(--bz-ink-2)]">
                  {preset === 'today' ? (en ? 'Today' : '今日') : en ? 'Current' : '当前区间'}
                </span>
              </div>

              <div className="flex flex-col items-center gap-2 flex-1">
                <div className="w-full h-32 flex items-end justify-center gap-2">
                  <div
                    className="w-7 rounded-t-lg transition-all duration-500 opacity-75"
                    style={{
                      height: `${Math.max(6, ((preset === 'today' ? yestNewUv : data.previousTotals?.newVisitors ?? 0) / maxVisitorBar) * 100)}%`,
                      background: 'linear-gradient(180deg, #38bdf8 0%, var(--bz-accent) 100%)',
                    }}
                  />
                  <div
                    className="w-7 rounded-t-lg transition-all duration-500 opacity-75"
                    style={{
                      height: `${Math.max(6, ((preset === 'today' ? yestRetUv : data.previousTotals?.returningVisitors ?? 0) / maxVisitorBar) * 100)}%`,
                      background: 'linear-gradient(180deg, #fbbf24 0%, #f59e0b 100%)',
                    }}
                  />
                </div>
                <span className="text-[11px] font-medium text-[var(--bz-ink-3)]">
                  {preset === 'today' ? (en ? 'Yesterday' : '昨日') : en ? 'Previous' : '上一周期'}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 mt-3 tabular-nums">
            <button
              type="button"
              onClick={() => setFilter('visitorType', filters.visitorType === 'new' ? undefined : 'new')}
              className={`rounded-xl p-3 text-left border transition-all ${
                filters.visitorType === 'new'
                  ? 'border-[var(--bz-accent)] bg-[var(--bz-accent-soft)]/50'
                  : 'border-[var(--bz-border)] bg-[var(--bz-surface-hover)]/60 hover:border-[var(--bz-accent)]/40'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--bz-ink-2)]">
                <UserPlus className="w-3.5 h-3.5 text-[var(--bz-accent)]" />
                {en ? 'New' : '新访客'}
              </div>
              <div className="text-base font-bold text-[var(--bz-ink)] mt-1">
                {formatNumber(newUv)}
              </div>
              <div className="text-sm font-bold text-[var(--bz-accent)] mt-0.5">
                {newShare.toFixed(2)}%
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setFilter('visitorType', filters.visitorType === 'returning' ? undefined : 'returning')
              }
              className={`rounded-xl p-3 text-left border transition-all ${
                filters.visitorType === 'returning'
                  ? 'border-[#f59e0b] bg-[#f59e0b]/10'
                  : 'border-[var(--bz-border)] bg-[var(--bz-surface-hover)]/60 hover:border-[#f59e0b]/40'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--bz-ink-2)]">
                <UserCheck className="w-3.5 h-3.5 text-[#f59e0b]" />
                {en ? 'Returning' : '老访客'}
              </div>
              <div className="text-base font-bold text-[var(--bz-ink)] mt-1">
                {formatNumber(returningUv)}
              </div>
              <div className="text-sm font-bold text-[#f59e0b] mt-0.5">
                {returningShare.toFixed(2)}%
              </div>
            </button>
          </div>
        </Card>
      </div>

      {/* Row 3: 3-Column Granular Breakdown (来路 UV | 受访页 PV | 入口页 入口次数) — Exact 51.LA Parity */}
      <div className="grid lg:grid-cols-3 gap-5">
        {/* Card 1: 来路 (Referrer Domains by UV / Channels) */}
        <Card className="flex flex-col">
          <CardHeader
            title={en ? 'Referrers' : '来路'}
            icon={<Compass className="w-4 h-4" />}
            action={
              <div className="flex items-center gap-1.5">
                <SegmentedTabs
                  size="sm"
                  value={sourceView}
                  onChange={setSourceView}
                  options={[
                    { value: 'domain', label: en ? 'Domains' : '来路网站' },
                    { value: 'channel', label: en ? 'Channels' : '渠道' },
                  ]}
                />
                <button
                  type="button"
                  onClick={() => setPage('acquisition')}
                  className="bz-btn-ghost px-1.5 py-1 text-xs text-[var(--bz-ink-3)] hover:text-[var(--bz-accent)]"
                >
                  {en ? 'More' : '详情'} <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            }
          />
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--bz-ink-3)] px-2 pb-2 border-b border-[var(--bz-border)]/60">
            <span>{sourceView === 'domain' ? (en ? 'Referrer Host' : '来路网站') : en ? 'Channel' : '来源渠道'}</span>
            <span>{en ? 'Visitors (UV)' : '访客数'}</span>
          </div>

          {sourceView === 'domain' ? (
            top10RefItems.length > 0 ? (
              <div className="space-y-1 mt-2 flex-1 flex flex-col justify-between">
                <div className="space-y-1">
                  {top10RefItems.map((item) => {
                    const maxUv = Math.max(...top10RefItems.map((r) => r.uv), 1);
                    const widthPct = Math.max(3, (item.uv / maxUv) * 100);
                    const isSelected = filters.referrer === item.key;
                    const isAi = item.extra?.channel === 'ai';
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() =>
                          setFilter('referrer', filters.referrer === item.key ? undefined : item.key)
                        }
                        className={`relative w-full text-left rounded-lg overflow-hidden transition-all ${
                          isSelected
                            ? 'ring-1 ring-[var(--bz-accent)]/50 bg-[var(--bz-accent-soft)]/30'
                            : 'hover:bg-[var(--bz-surface-muted)]/60'
                        }`}
                      >
                        <div
                          className="absolute inset-y-0 left-0 rounded-lg transition-all duration-500"
                          style={{
                            width: `${widthPct}%`,
                            background: 'var(--bz-accent)',
                            opacity: isSelected ? 0.2 : 0.08,
                          }}
                        />
                        <div className="relative z-10 flex items-center justify-between gap-2 px-2.5 py-1.5">
                          <div className="min-w-0 flex items-center gap-1.5">
                            <span className="text-[12.5px] font-medium text-[var(--bz-ink)] truncate">
                              {item.key === '(direct)'
                                ? en
                                  ? 'Direct / Bookmarks'
                                  : '直接输入网址访问'
                                : item.label}
                            </span>
                            {isAi && <Badge tone="teal">AI</Badge>}
                          </div>
                          <span className="text-[13px] font-bold tabular-nums text-[var(--bz-ink)] shrink-0">
                            {formatNumber(item.uv)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="pt-2 mt-2 border-t border-[var(--bz-border)]/60 flex items-center justify-between px-2 text-[11.5px] text-[var(--bz-ink-3)] tabular-nums">
                  {restRefCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => setPage('acquisition')}
                      className="hover:text-[var(--bz-accent)]"
                    >
                      {en ? `+ ${restRefCount} other domains (${restRefUv} UV)` : `其他 ${restRefCount} 个来路 (${restRefUv} UV)`}
                    </button>
                  ) : (
                    <span>{en ? `${referrers.length} sources` : `共 ${referrers.length} 个来路`}</span>
                  )}
                  <span>
                    {en ? 'Total UV' : '总访客'} <strong className="text-[var(--bz-ink-2)]">{formatNumber(totalUv)}</strong>
                  </span>
                </div>
              </div>
            ) : (
              <div className="py-10 text-center text-xs text-[var(--bz-ink-3)]">
                {en ? 'No referrer records' : '暂无来路数据'}
              </div>
            )
          ) : (
            <div className="mt-2">
              <BreakdownBarList
                items={data.topSources
                  .slice()
                  .sort((a, b) => b.uv - a.uv)
                  .map((s) => ({
                    key: s.key,
                    label: channelLabel(s.key, lang),
                    value: s.uv,
                    share: s.uvShare ?? s.share,
                    subText: `${s.pv} PV`,
                  }))}
                activeKey={filters.channel}
                barColor="var(--bz-teal)"
                onSelect={(item) =>
                  setFilter('channel', filters.channel === item.key ? undefined : item.key)
                }
                maxItems={8}
              />
            </div>
          )}
        </Card>

        {/* Card 2: 受访页 (Visited Pages by PV) */}
        <Card className="flex flex-col">
          <CardHeader
            title={en ? 'Visited Pages' : '受访页'}
            icon={<FileText className="w-4 h-4" />}
            action={
              <button
                type="button"
                onClick={() => setPage('content')}
                className="bz-btn-ghost px-1.5 py-1 text-xs text-[var(--bz-ink-3)] hover:text-[var(--bz-accent)]"
              >
                {en ? 'Details' : '详情'} <ChevronRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--bz-ink-3)] px-2 pb-2 border-b border-[var(--bz-border)]/60">
            <span>{en ? 'Page Address' : '页面地址'}</span>
            <span>{en ? 'Views (PV)' : '查看次数'}</span>
          </div>

          {top10PageItems.length > 0 ? (
            <div className="space-y-1 mt-2 flex-1 flex flex-col justify-between">
              <div className="space-y-1">
                {top10PageItems.map((p) => {
                  const maxPv = Math.max(...top10PageItems.map((i) => i.pv), 1);
                  const widthPct = Math.max(3, (p.pv / maxPv) * 100);
                  const isSelected = filters.path === p.key;
                  return (
                    <div key={p.key} className="group flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setInspectedPath(p.key)}
                        className={`relative flex-1 min-w-0 text-left rounded-lg overflow-hidden transition-all ${
                          isSelected
                            ? 'ring-1 ring-[var(--bz-accent)]/50 bg-[var(--bz-accent-soft)]/30'
                            : 'hover:bg-[var(--bz-surface-muted)]/60'
                        }`}
                      >
                        <div
                          className="absolute inset-y-0 left-0 rounded-lg transition-all duration-500"
                          style={{
                            width: `${widthPct}%`,
                            background: '#f59e0b',
                            opacity: isSelected ? 0.22 : 0.1,
                          }}
                        />
                        <div className="relative z-10 flex items-center justify-between gap-2 px-2.5 py-1.5">
                          <span
                            className={`text-[12.5px] truncate font-mono ${
                              isSelected ? 'font-semibold text-[var(--bz-accent)]' : 'text-[var(--bz-ink)]'
                            }`}
                            title={`https://${activeSite.domain}${p.key}`}
                          >
                            {p.key}
                          </span>
                          <span className="text-[13px] font-bold tabular-nums text-[var(--bz-ink)] shrink-0">
                            {formatNumber(p.pv)}
                          </span>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="pt-2 mt-2 border-t border-[var(--bz-border)]/60 flex items-center justify-between px-2 text-[11.5px] text-[var(--bz-ink-3)] tabular-nums">
                {restPageCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setPage('content')}
                    className="hover:text-[var(--bz-accent)]"
                  >
                    {en ? `+ ${restPageCount} other pages (${restPagePv} PV)` : `其他 ${restPageCount} 个页面：${formatNumber(restPagePv)}`}
                  </button>
                ) : (
                  <span>{en ? `${data.topPages.length} pages` : `共 ${data.topPages.length} 个受访页`}</span>
                )}
                <span>
                  {en ? 'Total PV' : '合计'} <strong className="text-[var(--bz-ink-2)]">{formatNumber(data.totals.pv)}</strong>
                </span>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-[var(--bz-ink-3)]">
              {en ? 'No pageviews yet' : '暂无受访页面记录'}
            </div>
          )}
        </Card>

        {/* Card 3: 入口页 (Entry Pages by Entry Count) */}
        <Card className="flex flex-col">
          <CardHeader
            title={en ? 'Entry Pages' : '入口页'}
            icon={<DoorOpen className="w-4 h-4" />}
            action={
              <button
                type="button"
                onClick={() => setPage('content')}
                className="bz-btn-ghost px-1.5 py-1 text-xs text-[var(--bz-ink-3)] hover:text-[var(--bz-accent)]"
              >
                {en ? 'Details' : '详情'} <ChevronRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--bz-ink-3)] px-2 pb-2 border-b border-[var(--bz-border)]/60">
            <span>{en ? 'Landing Address' : '页面地址'}</span>
            <span>{en ? 'Entries' : '入口次数'}</span>
          </div>

          {top10EntryItems.length > 0 ? (
            <div className="space-y-1 mt-2 flex-1 flex flex-col justify-between">
              <div className="space-y-1">
                {top10EntryItems.map((p) => {
                  const entryCount = p.entries ?? p.sessions;
                  const maxEntries = Math.max(
                    ...top10EntryItems.map((i) => i.entries ?? i.sessions),
                    1,
                  );
                  const widthPct = Math.max(3, (entryCount / maxEntries) * 100);
                  const isSelected = filters.path === p.key;
                  return (
                    <div key={p.key} className="group flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setInspectedPath(p.key)}
                        className={`relative flex-1 min-w-0 text-left rounded-lg overflow-hidden transition-all ${
                          isSelected
                            ? 'ring-1 ring-[var(--bz-teal)]/50 bg-[var(--bz-teal-soft)]/30'
                            : 'hover:bg-[var(--bz-surface-muted)]/60'
                        }`}
                      >
                        <div
                          className="absolute inset-y-0 left-0 rounded-lg transition-all duration-500"
                          style={{
                            width: `${widthPct}%`,
                            background: 'var(--bz-teal)',
                            opacity: isSelected ? 0.22 : 0.1,
                          }}
                        />
                        <div className="relative z-10 flex items-center justify-between gap-2 px-2.5 py-1.5">
                          <span
                            className={`text-[12.5px] truncate font-mono ${
                              isSelected ? 'font-semibold text-[var(--bz-teal)]' : 'text-[var(--bz-ink)]'
                            }`}
                            title={`https://${activeSite.domain}${p.key}`}
                          >
                            {p.key}
                          </span>
                          <span className="text-[13px] font-bold tabular-nums text-[var(--bz-ink)] shrink-0">
                            {formatNumber(entryCount)}
                          </span>
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
              <div className="pt-2 mt-2 border-t border-[var(--bz-border)]/60 flex items-center justify-between px-2 text-[11.5px] text-[var(--bz-ink-3)] tabular-nums">
                {restEntryCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setPage('content')}
                    className="hover:text-[var(--bz-accent)]"
                  >
                    {en ? `+ ${restEntryCount} other pages (${restEntrySum})` : `其他 ${restEntryCount} 个入口页：${formatNumber(restEntrySum)}`}
                  </button>
                ) : (
                  <span>{en ? `${entryPages.length} landing pages` : `共 ${entryPages.length} 个入口页`}</span>
                )}
                <span>
                  {en ? 'Total Sessions' : '合计'} <strong className="text-[var(--bz-ink-2)]">{formatNumber(data.totals.sessions)}</strong>
                </span>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-[var(--bz-ink-3)]">
              {en ? 'No entry records yet' : '暂无入口页面记录'}
            </div>
          )}
        </Card>
      </div>

      {/* Row 4: Geography (Map + Top 10 Provinces by UV) & Terminal Devices (by UV) */}
      <div className="grid lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7">
          <CardHeader
            title={en ? 'Regions' : '地域'}
            subtitle={en ? 'Ranked by unique visitors (UV) · Click to filter' : '按访客数 (UV) 统计 · 点击地图或省份下钻筛选'}
            icon={<Globe2 className="w-4 h-4" />}
            action={
              <div className="flex items-center gap-1.5">
                <SegmentedTabs
                  size="sm"
                  value={geoView}
                  onChange={setGeoView}
                  options={[
                    { value: 'china', label: en ? 'Provinces' : '国内省份' },
                    { value: 'country', label: en ? 'Countries' : '国家/地区' },
                  ]}
                />
                <button
                  type="button"
                  onClick={() => setPage('audience')}
                  className="bz-btn-ghost px-1.5 py-1 text-xs text-[var(--bz-ink-3)] hover:text-[var(--bz-accent)]"
                >
                  {en ? 'Details' : '详情'} <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            }
          />

          {geoView === 'china' ? (
            <div className="grid md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-7">
                <ChinaGeoMap
                  data={chinaProvinces.map((r) => ({ name: r.key, value: r.uv }))}
                  unitLabel={en ? 'Visitors (UV)' : '访客数'}
                  height={310}
                  onSelectRegion={(name) =>
                    setFilter('region', filters.region === name ? undefined : name)
                  }
                />
              </div>
              <div className="md:col-span-5">
                <div className="flex items-center justify-between text-[11px] font-medium text-[var(--bz-ink-3)] px-2 pb-1.5 border-b border-[var(--bz-border)]/60">
                  <span>{en ? 'Province' : '省份'}</span>
                  <span>{en ? 'Visitors' : '访客数'}</span>
                </div>
                {top10ChinaProvinces.length > 0 ? (
                  <div className="space-y-1 mt-1.5">
                    {top10ChinaProvinces.map((r, idx) => {
                      const isSelected = filters.region === r.key;
                      const rankBg =
                        idx === 0
                          ? '#f97316'
                          : idx === 1
                            ? '#eab308'
                            : idx === 2
                              ? '#10b981'
                              : 'transparent';
                      return (
                        <button
                          key={r.key}
                          type="button"
                          onClick={() =>
                            setFilter('region', isSelected ? undefined : r.key)
                          }
                          className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-left transition-colors ${
                            isSelected
                              ? 'bg-[var(--bz-accent-soft)]/50 text-[var(--bz-accent)] font-semibold'
                              : idx === 0
                                ? 'bg-[#f59e0b]/8 hover:bg-[var(--bz-surface-hover)]'
                                : 'hover:bg-[var(--bz-surface-hover)]'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4 h-4 rounded-xs text-[10.5px] font-bold flex items-center justify-center shrink-0 tabular-nums ${
                                idx < 3 ? 'text-white' : 'text-[var(--bz-ink-3)]'
                              }`}
                              style={{ background: rankBg }}
                            >
                              {idx + 1}
                            </span>
                            <span className="text-[12.5px] text-[var(--bz-ink)] truncate">
                              {provinceLabel(r.key, lang)}
                            </span>
                          </div>
                          <span className="text-[13px] font-bold tabular-nums text-[var(--bz-ink)]">
                            {formatNumber(r.uv)}
                          </span>
                        </button>
                      );
                    })}
                    {(restChinaProvincesUv > 0 || nonChinaUv > 0) && (
                      <div className="pt-2 mt-1.5 border-t border-[var(--bz-border)]/60 flex items-center justify-between px-2 text-[11px] text-[var(--bz-ink-3)] tabular-nums">
                        <span>
                          {restChinaProvincesUv > 0 ? `其他省份 ${restChinaProvincesUv}` : ''}
                          {restChinaProvincesUv > 0 && nonChinaUv > 0 ? ' · ' : ''}
                          {nonChinaUv > 0 ? `海外/其他 ${nonChinaUv}` : ''}
                        </span>
                        <span>总计 {formatNumber(totalUv)}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-10 text-center text-xs text-[var(--bz-ink-3)]">
                    {en ? 'No domestic province visits' : '暂无国内省份访问记录'}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <BreakdownBarList
              items={sortedCountries.map((c) => ({
                key: c.key,
                label: countryLabel(c.key, lang),
                value: c.uv,
                share: c.uvShare ?? c.share,
                subText: `${c.pv} PV`,
              }))}
              activeKey={filters.country}
              onSelect={(item) =>
                setFilter('country', filters.country === item.key ? undefined : item.key)
              }
              maxItems={10}
            />
          )}
        </Card>

        <Card className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <CardHeader
              title={en ? 'Devices & Terminals' : '终端设备'}
              subtitle={en ? 'Counted by unique visitors (UV)' : '按访客数 (UV) 统计'}
              icon={<Laptop className="w-4 h-4" />}
              action={
                <div className="flex items-center gap-1.5">
                  <SegmentedTabs
                    size="sm"
                    value={techView}
                    onChange={setTechView}
                    options={[
                      { value: 'device', label: en ? 'Device' : '设备' },
                      { value: 'browser', label: en ? 'Browser' : '浏览器' },
                      { value: 'os', label: en ? 'OS' : '系统' },
                    ]}
                  />
                  <button
                    type="button"
                    onClick={() => setPage('audience')}
                    className="bz-btn-ghost px-1.5 py-1 text-xs text-[var(--bz-ink-3)] hover:text-[var(--bz-accent)]"
                  >
                    {en ? 'Details' : '详情'} <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              }
            />

            <DonutChart
              data={techList.slice(0, 6).map((item) => ({
                name: techView === 'device' ? deviceLabel(item.key, lang) : item.label,
                value: item.uv,
              }))}
              centerValue={formatNumber(data.totals.uv)}
              centerLabel={en ? 'Visitors (UV)' : '终端访客数'}
              height={205}
            />
          </div>

          {techView === 'device' ? (
            <div className="grid grid-cols-3 gap-2.5 mt-2 tabular-nums">
              <button
                type="button"
                onClick={() =>
                  setFilter('device', filters.device === 'desktop' ? undefined : 'desktop')
                }
                className={`rounded-xl p-3 text-center border transition-all ${
                  filters.device === 'desktop'
                    ? 'border-[var(--bz-accent)] bg-[var(--bz-accent-soft)]/45'
                    : 'border-[var(--bz-border)] bg-[var(--bz-surface-hover)]/65 hover:border-[var(--bz-accent)]/40'
                }`}
              >
                <Monitor className="w-5 h-5 mx-auto text-[var(--bz-accent)] mb-1" />
                <div className="text-[11px] text-[var(--bz-ink-2)]">
                  {en ? 'Desktop' : '电脑端'}
                </div>
                <div className="text-lg font-bold text-[var(--bz-ink)] mt-0.5">
                  {formatNumber(desktopUv)}
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setFilter('device', filters.device === 'mobile' ? undefined : 'mobile')
                }
                className={`rounded-xl p-3 text-center border transition-all ${
                  filters.device === 'mobile'
                    ? 'border-[#f59e0b] bg-[#f59e0b]/12'
                    : 'border-[var(--bz-border)] bg-[var(--bz-surface-hover)]/65 hover:border-[#f59e0b]/40'
                }`}
              >
                <Smartphone className="w-5 h-5 mx-auto text-[#f59e0b] mb-1" />
                <div className="text-[11px] text-[var(--bz-ink-2)]">
                  {en ? 'Mobile' : '移动端'}
                </div>
                <div className="text-lg font-bold text-[var(--bz-ink)] mt-0.5">
                  {formatNumber(mobileUv)}
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setFilter('device', filters.device === 'other' ? undefined : 'other')
                }
                className={`rounded-xl p-3 text-center border transition-all ${
                  filters.device === 'other' || filters.device === 'tablet'
                    ? 'border-[var(--bz-teal)] bg-[var(--bz-teal-soft)]/50'
                    : 'border-[var(--bz-border)] bg-[var(--bz-surface-hover)]/65 hover:border-[var(--bz-teal)]/40'
                }`}
              >
                <Tablet className="w-5 h-5 mx-auto text-[var(--bz-teal)] mb-1" />
                <div className="text-[11px] text-[var(--bz-ink-2)]">
                  {en ? 'Other / Tablet' : '其他'}
                </div>
                <div className="text-lg font-bold text-[var(--bz-ink)] mt-0.5">
                  {formatNumber(otherUv)}
                </div>
              </button>
            </div>
          ) : (
            <div className="mt-2">
              <BreakdownBarList
                items={techList.map((item) => ({
                  key: item.key,
                  label: item.label,
                  value: item.uv,
                  share: item.uvShare ?? item.share,
                  subText: `${item.pv} PV`,
                }))}
                activeKey={techView === 'browser' ? filters.browser : filters.os}
                onSelect={(item) => {
                  if (techView === 'browser') {
                    setFilter('browser', filters.browser === item.key ? undefined : item.key);
                  } else {
                    setFilter('os', filters.os === item.key ? undefined : item.key);
                  }
                }}
                maxItems={5}
              />
            </div>
          )}
        </Card>
      </div>

      {/* Row 5: Local Real-Time Insights Strip */}
      {data.insights.length > 0 && (
        <div
          className="grid gap-3.5"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}
        >
          {data.insights.map((ins) => (
            <button
              key={ins.id}
              type="button"
              onClick={() => {
                if (ins.targetPage) setPage(ins.targetPage as never);
              }}
              className="bz-card p-4 text-left hover:border-[var(--bz-accent)]/40 transition-all flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <Badge
                  tone={
                    ins.tone === 'positive'
                      ? 'teal'
                      : ins.tone === 'warning'
                        ? 'amber'
                        : 'accent'
                  }
                >
                  {ins.tone === 'positive'
                    ? en
                      ? 'Growth'
                      : '增长信号'
                    : ins.tone === 'warning'
                      ? en
                        ? 'Watch'
                        : '值得关注'
                      : en
                        ? 'Signal'
                        : '流量特征'}
                </Badge>
                {ins.metric && (
                  <span className="text-xs font-bold tabular-nums text-[var(--bz-ink)]">
                    {ins.metric}
                  </span>
                )}
              </div>
              <div className="text-[13.5px] font-semibold text-[var(--bz-ink)] leading-snug">
                {ins.title}
              </div>
              <p className="text-xs text-[var(--bz-ink-2)] leading-relaxed line-clamp-2">
                {ins.detail}
              </p>
            </button>
          ))}
        </div>
      )}

      {/* Row 6: Goals Summary Bar */}
      {data.goals.length > 0 && (
        <Card>
          <CardHeader
            title={en ? 'Conversion Goals' : '核心转化目标'}
            subtitle={en ? 'Active goals completed in this range' : '当前日期区间内已达成的业务目标'}
            icon={<Target className="w-4 h-4" />}
            action={
              <button
                type="button"
                onClick={() => setPage('behavior')}
                className="bz-btn-ghost text-xs text-[var(--bz-accent)]"
              >
                {en ? 'Funnels & Retention' : '漏斗与留存'} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {data.goals.map((g) => (
              <div
                key={g.id}
                className="rounded-xl border border-[var(--bz-border)] p-4 flex items-center justify-between gap-3"
                style={{ background: 'var(--bz-surface-hover)' }}
              >
                <div className="min-w-0">
                  <div className="text-[13.5px] font-semibold text-[var(--bz-ink)] truncate">
                    {g.name}
                  </div>
                  <div className="text-xs text-[var(--bz-ink-3)] mt-0.5 font-mono truncate">
                    {g.type === 'event' ? `event: ${g.matchValue}` : `path: ${g.matchValue}`}
                  </div>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-lg font-bold text-[var(--bz-ink)]">
                    {formatNumber(g.conversions)}
                  </div>
                  <div className="text-xs font-semibold text-[var(--bz-teal)]">
                    {g.conversionRate}% {en ? 'CVR' : '转化'}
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
              ? 'Pin releases, marketing launches, or incidents directly onto your traffic trend chart.'
              : '记录版本发布、文章推广或服务器变更时间点，直接标记在趋势曲线上方便后续复盘流量波动。'}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--bz-ink-2)]">{en ? 'Date' : '标注日期'}</span>
              <input
                type="date"
                required
                value={noteDate}
                onChange={(e) => setNoteDate(e.target.value)}
                className="bz-input"
              />
            </label>
            <div className="block space-y-1 text-xs">
              <span className="font-semibold text-[var(--bz-ink-2)]">{en ? 'Category' : '标注类型'}</span>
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
            <span className="font-semibold text-[var(--bz-ink-2)]">{en ? 'Title' : '事件说明'}</span>
            <input
              required
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder={en ? 'e.g. Launched v2.1 on Product Hunt' : '例如：发布 v2.1 新版本 / 登上技术周刊'}
              className="bz-input"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setNoteModal(false)} className="bz-btn-ghost">
              {en ? 'Cancel' : '取消'}
            </button>
            <button type="submit" disabled={savingNote} className="bz-btn-primary">
              {savingNote ? '保存中…' : en ? 'Save Milestone' : '保存标注'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
