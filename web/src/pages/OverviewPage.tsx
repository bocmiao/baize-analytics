import React, { useEffect, useState } from 'react';
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart2,
  BookmarkPlus,
  ChevronRight,
  Clock,
  Compass,
  Eye,
  FileText,
  Flame,
  Globe2,
  Laptop,
  LineChart,
  MousePointerClick,
  Network,
  Sparkles,
  Target,
  TrendingDown,
  Users,
  X,
} from 'lucide-react';
import type { OverviewResponse } from '@shared/types';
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
  formatDuration,
  formatNumber,
  formatPercent,
  shiftDays,
} from '@/lib/format';

type MetricKey = 'pv' | 'uv' | 'uniqueIps' | 'sessions' | 'bounceRate' | 'avgDuration';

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
  const [metric, setMetric] = useState<MetricKey>('pv');
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const [geoView, setGeoView] = useState<'map' | 'region' | 'country'>('map');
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
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i} padding="p-4">
              <LoadingSkeleton rows={2} />
            </Card>
          ))}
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
    pv: t('pv'),
    uv: t('uv'),
    uniqueIps: t('uniqueIps'),
    sessions: t('sessions'),
    bounceRate: t('bounceRate'),
    avgDuration: t('avgDuration'),
  };

  const seriesValues = data.series.map((p) => {
    if (metric === 'bounceRate') return Number((p.bounceRate * 100).toFixed(1));
    return p[metric];
  });
  const prevSeriesValues =
    compare && data.previousSeries
      ? data.previousSeries.map((p) => {
          if (metric === 'bounceRate') return Number((p.bounceRate * 100).toFixed(1));
          return p[metric];
        })
      : null;

  const techList =
    techView === 'browser'
      ? data.browsers
      : techView === 'os'
        ? data.operatingSystems
        : data.devices;

  const pulse = data.todayPulse;
  const pulsePositive = (pulse?.deltaVsYesterdaySameTime ?? 0) >= 0;

  return (
    <div className="space-y-5">
      {/* Compact Today Pulse & Forecast Strip (51.LA/Baidu utility with Linear craft) */}
      {pulse && (
        <div className="bz-card px-4 py-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 text-xs">
          <div className="flex items-center flex-wrap gap-x-5 gap-y-2 tabular-nums">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--bz-ink)]">
              <Flame className="w-3.5 h-3.5 text-[var(--bz-accent)]" />
              {en ? 'Today Pulse' : '今日实时脉搏'}
            </span>
            <span className="text-[var(--bz-ink-2)]">
              {en ? 'Today' : '今日'}{' '}
              <strong className="text-[var(--bz-ink)] text-[13px]">
                <AnimatedNumber value={pulse.todayPv} formatter={formatNumber} />
              </strong>{' '}
              PV ·{' '}
              <strong className="text-[var(--bz-ink)]">
                <AnimatedNumber value={pulse.todayUv} formatter={formatNumber} />
              </strong>{' '}
              UV ·{' '}
              <strong className="text-[var(--bz-ink)]">
                <AnimatedNumber value={pulse.todayIps} formatter={formatNumber} />
              </strong>{' '}
              IP
            </span>
            <span className="text-[var(--bz-ink-2)] flex items-center gap-1.5">
              {en ? 'Yesterday same time' : '昨日此时'}{' '}
              <strong className="text-[var(--bz-ink)]">
                <AnimatedNumber value={pulse.yesterdaySameTimePv} formatter={formatNumber} />
              </strong>{' '}
              PV
              {pulse.deltaVsYesterdaySameTime !== null && (
                <span
                  className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold"
                  style={{
                    background: pulsePositive ? 'var(--bz-teal-soft)' : 'var(--bz-rose-soft)',
                    color: pulsePositive ? 'var(--bz-teal)' : 'var(--bz-rose)',
                  }}
                >
                  {pulsePositive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                  {Math.abs(pulse.deltaVsYesterdaySameTime).toFixed(1)}%
                </span>
              )}
            </span>
            <span className="text-[var(--bz-ink-2)]">
              {en ? 'Forecast' : '预计今日'}{' '}
              <strong className="text-[var(--bz-accent)]">
                <AnimatedNumber value={pulse.forecastTodayPv} formatter={formatNumber} />
              </strong>{' '}
              PV
              <span className="text-[var(--bz-ink-3)] ml-1">({en ? `Day ${pulse.progressPercent}%` : `今日已过 ${pulse.progressPercent}%`})</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => setPage('realtime')}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-all hover:opacity-85 hover:-translate-y-0.5 shrink-0"
            style={{ background: 'var(--bz-teal-soft)', color: 'var(--bz-teal)' }}
          >
            <span className="bz-live-dot" />
            <span className="tabular-nums">
              {en ? `${data.activeVisitors} live` : `${data.activeVisitors} 人在线`}
            </span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* 6 Hero KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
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
          label={t('uniqueIps')}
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
          value={formatDuration(data.totals.avgDuration, lang)}
          numericValue={data.totals.avgDuration}
          valueFormatter={(n) => formatDuration(Math.round(n), lang)}
          delta={data.delta?.avgDuration}
          sparkline={data.series.map((p) => p.avgDuration)}
          active={metric === 'avgDuration'}
          onClick={() => setMetric('avgDuration')}
          icon={<Clock className="w-4 h-4" />}
        />
      </div>

      {/* Main Trend Chart with Bar/Area toggle & Milestone Annotations */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-[15.5px] font-semibold text-[var(--bz-ink)]">
                {en ? `Traffic Trend · ${metricLabelMap[metric]}` : `访问趋势 · ${metricLabelMap[metric]}`}
              </h2>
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
            <p className="text-xs text-[var(--bz-ink-3)] mt-0.5">
              {data.granularity === 'hour'
                ? en ? 'Hourly intervals' : '按小时统计'
                : data.granularity === 'week'
                  ? en ? 'Weekly aggregate' : '按周聚合'
                  : en ? 'Daily intervals' : '按日统计'}
              {compare ? (en ? ' · Dashed line shows previous period' : ' · 虚线为上一等长周期对照') : ''}
              {data.granularity === 'day' && from !== to
                ? en
                  ? ' · Click any day to zoom into 24h view'
                  : ' · 点击图中任意日期节点可下钻 24h 曲线'
                : ''}
            </p>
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
                  chartType === 'area' ? 'bg-[var(--bz-surface)] text-[var(--bz-accent)] shadow-xs' : 'text-[var(--bz-ink-3)]'
                }`}
                title={en ? 'Area chart' : '面积折线图'}
              >
                <LineChart className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setChartType('bar')}
                className={`p-1.5 rounded-md transition-all ${
                  chartType === 'bar' ? 'bg-[var(--bz-surface)] text-[var(--bz-accent)] shadow-xs' : 'text-[var(--bz-ink-3)]'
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
              {en ? 'Add Milestone' : '添加标注'}
            </button>

            <button
              type="button"
              onClick={() => setPage('ai')}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-opacity hover:opacity-90"
              style={{ background: 'var(--bz-accent-soft)', color: 'var(--bz-accent)' }}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {en ? 'Ask Baize AI' : '问白泽 AI'}
            </button>
          </div>
        </div>

        <TrendAreaChart
          labels={data.series.map((p) => p.label)}
          values={seriesValues}
          previousValues={prevSeriesValues}
          seriesName={metricLabelMap[metric]}
          previousName={en ? 'Previous period' : '上一周期'}
          chartType={chartType}
          annotations={data.annotations}
          height={295}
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

        {/* Milestone Pills Strip */}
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

      {/* Local Real-Time Insights Strip */}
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
                    ? en ? 'Growth' : '增长信号'
                    : ins.tone === 'warning'
                      ? en ? 'Watch' : '值得关注'
                      : en ? 'Signal' : '流量特征'}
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

      {/* Primary Breakdown Bento: Top Pages (with Inspect Drawer!) & Top Sources */}
      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader
            title={en ? 'Top Pages' : '热门受访页面'}
            subtitle={en ? 'Click to filter · Click eye icon for deep page inspector' : '点击页面交叉筛选 · 点击右侧图标展开单页深度洞察'}
            icon={<FileText className="w-4 h-4" />}
            action={
              <button
                type="button"
                onClick={() => setPage('content')}
                className="bz-btn-ghost text-xs text-[var(--bz-accent)]"
              >
                {en ? 'All content' : '全部内容'} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          {data.topPages.length ? (
            <div className="space-y-1.5">
              {data.topPages.slice(0, 8).map((p) => {
                const maxPv = Math.max(...data.topPages.slice(0, 8).map((i) => i.pv), 1);
                const widthPct = Math.max(3, (p.pv / maxPv) * 100);
                const isSelected = filters.path === p.key;
                return (
                  <div key={p.key} className="group flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setFilter('path', p.key)}
                      className={`relative flex-1 min-w-0 text-left rounded-lg overflow-hidden transition-all duration-150 ${
                        isSelected
                          ? 'ring-1 ring-[var(--bz-accent)]/50 bg-[var(--bz-accent-soft)]/30'
                          : 'hover:bg-[var(--bz-surface-muted)]/60'
                      }`}
                    >
                      <div
                        className="absolute inset-y-0 left-0 rounded-lg transition-all duration-500 ease-out"
                        style={{
                          width: `${widthPct}%`,
                          background: 'var(--bz-accent)',
                          opacity: isSelected ? 0.2 : 0.1,
                        }}
                      />
                      <div className="relative z-10 flex items-center justify-between gap-2 px-2.5 py-2">
                        <div className="min-w-0 flex items-center gap-2">
                          <span
                            className={`text-[13px] truncate font-mono ${
                              isSelected ? 'font-semibold text-[var(--bz-accent)]' : 'font-medium text-[var(--bz-ink)]'
                            }`}
                            title={p.key}
                          >
                            {p.key === '/' ? (en ? '/ (Home)' : '/ (首页)') : p.key}
                          </span>
                          <span className="text-[11px] text-[var(--bz-ink-3)] shrink-0">
                            {p.uv} UV
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span className="text-[13px] font-semibold text-[var(--bz-ink)]">
                            {p.pv.toLocaleString()}
                          </span>
                          <span className="text-[11px] text-[var(--bz-ink-3)] w-11 text-right">
                            {p.share.toFixed(1)}%
                          </span>
                          <ChevronRight
                            className={`w-3.5 h-3.5 transition-all duration-150 ${
                              isSelected
                                ? 'text-[var(--bz-accent)] opacity-100'
                                : 'text-[var(--bz-ink-3)] opacity-0 -translate-x-1 group-hover:opacity-75 group-hover:translate-x-0'
                            }`}
                          />
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectedPath(p.key)}
                      className="bz-btn-ghost p-1.5 text-[var(--bz-ink-3)] hover:text-[var(--bz-accent)] shrink-0"
                      title={en ? 'Open page inspector' : '单页深度洞察'}
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-[var(--bz-ink-3)]">
              {en ? 'No pageviews yet' : '暂无页面记录'}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader
            title={en ? 'Traffic Sources' : '流量来源渠道'}
            subtitle={en ? 'Click any channel to cross-filter' : '点击任意渠道筛选该渠道下的页面与访客'}
            icon={<Compass className="w-4 h-4" />}
            action={
              <button
                type="button"
                onClick={() => setPage('acquisition')}
                className="bz-btn-ghost text-xs text-[var(--bz-accent)]"
              >
                {en ? 'Acquisition' : '来源与推广'} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          <BreakdownBarList
            items={data.topSources.map((s) => ({
              key: s.key,
              label: channelLabel(s.key, lang),
              value: s.pv,
              share: s.share,
              subText: `${s.uv} UV`,
            }))}
            activeKey={filters.channel}
            barColor="var(--bz-teal)"
            onSelect={(item) => setFilter('channel', item.key)}
            maxItems={8}
          />
        </Card>
      </div>

      {/* Secondary Bento: Geography Map + Devices/Browsers/OS */}
      <div className="grid lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7">
          <CardHeader
            title={en ? 'Geographic Distribution' : '访客地域分布'}
            subtitle={en ? 'Click any province or country to drill down' : '点击省市或国家立即下钻筛选'}
            icon={<Globe2 className="w-4 h-4" />}
            action={
              <SegmentedTabs
                size="sm"
                value={geoView}
                onChange={setGeoView}
                options={[
                  { value: 'map', label: en ? 'China Map' : '中国地图' },
                  { value: 'region', label: en ? 'Regions' : '省市排行' },
                  { value: 'country', label: en ? 'Countries' : '国家/地区' },
                ]}
              />
            }
          />
          {geoView === 'map' ? (
            <ChinaGeoMap
              data={data.topRegions.map((r) => ({ name: r.label, value: r.pv }))}
              height={310}
              onSelectRegion={(name) => setFilter('region', name)}
            />
          ) : geoView === 'region' ? (
            <BreakdownBarList
              items={data.topRegions.map((r) => ({
                key: r.key,
                label: r.label,
                value: r.pv,
                share: r.share,
                subText: `${r.uv} UV`,
              }))}
              activeKey={filters.region}
              onSelect={(item) => setFilter('region', item.key)}
              maxItems={9}
            />
          ) : (
            <BreakdownBarList
              items={data.topCountries.map((c) => ({
                key: c.key,
                label: countryLabel(c.key, lang),
                value: c.pv,
                share: c.share,
                subText: `${c.uv} UV`,
              }))}
              activeKey={filters.country}
              onSelect={(item) => setFilter('country', item.key)}
              maxItems={9}
            />
          )}
        </Card>

        <Card className="lg:col-span-5 flex flex-col">
          <CardHeader
            title={en ? 'Devices & Browsers' : '终端与浏览器'}
            subtitle={en ? 'Click to cross-filter' : '点击条目交叉筛选'}
            icon={<Laptop className="w-4 h-4" />}
            action={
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
            }
          />
          <DonutChart
            data={techList.slice(0, 6).map((item) => ({
              name: techView === 'device' ? deviceLabel(item.key, lang) : item.label,
              value: item.pv,
            }))}
            centerValue={formatNumber(data.totals.pv)}
            centerLabel={en ? 'Pageviews' : '总浏览量'}
            height={210}
          />
          <div className="mt-2">
            <BreakdownBarList
              items={techList.map((item) => ({
                key: item.key,
                label: techView === 'device' ? deviceLabel(item.key, lang) : item.label,
                value: item.pv,
                share: item.share,
              }))}
              activeKey={
                techView === 'device'
                  ? filters.device
                  : techView === 'browser'
                    ? filters.browser
                    : filters.os
              }
              onSelect={(item) => {
                if (techView === 'device') setFilter('device', item.key);
                else if (techView === 'browser') setFilter('browser', item.key);
                else setFilter('os', item.key);
              }}
              maxItems={4}
            />
          </div>
        </Card>
      </div>

      {/* Goals Summary Bar */}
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
