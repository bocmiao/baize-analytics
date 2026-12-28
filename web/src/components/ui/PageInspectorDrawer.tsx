import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Filter, Gauge, X } from 'lucide-react';
import type { PageDetailResponse } from '@shared/types';
import { apiFetch, buildQuery } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import { AnimatedNumber, Badge, BreakdownBarList, LoadingSkeleton } from '@/components/ui/Primitives';
import { DeviceIcon, ReferrerIcon } from '@/components/ui/BrandIcons';
import { TrendAreaChart } from '@/components/charts/EChart';
import { deviceLabel, formatDuration, formatNumber, formatPercent } from '@/lib/format';

export function PageInspectorDrawer() {
  const { activeSite, inspectedPath, setInspectedPath, from, to, filters, setFilter, lang, notify } = useApp();
  const en = lang === 'en';
  const [data, setData] = useState<PageDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!activeSite || !inspectedPath) return;
    setLoading(true);
    const qs = buildQuery({ from, to, ...filters, path: inspectedPath });
    apiFetch<PageDetailResponse>(`/api/sites/${activeSite.id}/analytics/page-detail${qs}`)
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [activeSite, inspectedPath, from, to, filters]);

  useEffect(() => {
    if (!inspectedPath) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectedPath(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspectedPath, setInspectedPath]);

  if (!inspectedPath || !activeSite) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-xs bz-backdrop-enter"
      onClick={() => setInspectedPath(null)}
    >
      <aside
        className="bz-drawer-enter w-full max-w-xl h-full bg-[var(--bz-surface)] border-l border-[var(--bz-border)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-[var(--bz-border)] shrink-0">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--bz-accent)]">
              {en ? 'Page Inspector' : '单页深度洞察'}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <h2 className="text-sm font-mono font-bold text-[var(--bz-ink)] truncate" title={inspectedPath}>
                {inspectedPath === '/' ? '/ (首页)' : inspectedPath}
              </h2>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(inspectedPath);
                  setCopied(true);
                  notify(en ? 'Path copied' : '页面路径已复制', 'success');
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="p-1 rounded-md text-[var(--bz-ink-3)] hover:text-[var(--bz-ink)] hover:bg-[var(--bz-surface-muted)] transition-colors shrink-0"
                title={en ? 'Copy path' : '复制路径'}
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[var(--bz-teal)]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <a
                href={`https://${activeSite.domain}${inspectedPath.startsWith('/') ? inspectedPath : `/${inspectedPath}`}`}
                target="_blank"
                rel="noreferrer"
                className="p-1 rounded-md text-[var(--bz-ink-3)] hover:text-[var(--bz-accent)] hover:bg-[var(--bz-surface-muted)] transition-colors shrink-0"
                title={en ? 'Open live page' : '新标签页打开线上页面'}
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setFilter('path', inspectedPath);
                setInspectedPath(null);
              }}
              className="bz-btn-secondary py-1.5 px-3 text-xs"
            >
              <Filter className="w-3.5 h-3.5" />
              {en ? 'Filter Dashboard' : '设为全局筛选'}
            </button>
            <button
              type="button"
              onClick={() => setInspectedPath(null)}
              className="bz-btn-ghost p-1.5"
              aria-label="关闭"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading && !data && <LoadingSkeleton rows={6} />}

          {data && (
            <div className={`space-y-6 transition-opacity duration-150 ${loading ? 'opacity-65' : 'opacity-100'}`}>
              {/* Key Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: en ? 'Pageviews' : '浏览量', num: data.totals.pv, fmt: (n: number) => formatNumber(Math.round(n)) },
                  { label: en ? 'Visitors' : '独立访客', num: data.totals.uv, fmt: (n: number) => formatNumber(Math.round(n)) },
                  { label: en ? 'Bounce Rate' : '跳出率', num: data.totals.bounceRate, fmt: (n: number) => formatPercent(n) },
                  { label: en ? 'Avg Dwell' : '平均停留', num: data.totals.avgDuration, fmt: (n: number) => formatDuration(Math.round(n), lang) },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-xl border border-[var(--bz-border)] p-3"
                    style={{ background: 'var(--bz-surface-hover)' }}
                  >
                    <div className="text-[11px] text-[var(--bz-ink-3)]">{m.label}</div>
                    <div className="text-lg font-bold tabular-nums text-[var(--bz-ink)] mt-1">
                      <AnimatedNumber value={m.num} formatter={m.fmt} />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 text-xs text-[var(--bz-ink-2)]">
                <Badge tone="accent">{en ? 'Entries' : '作为入口页'} {formatNumber(data.totals.entries)}</Badge>
                <Badge tone="neutral">{en ? 'Exits' : '作为退出页'} {formatNumber(data.totals.exits)}</Badge>
              </div>

              {/* Page Trend */}
              <div className="rounded-xl border border-[var(--bz-border)] p-4">
                <div className="text-xs font-semibold text-[var(--bz-ink)] mb-2">
                  {en ? 'Page Traffic Trend' : '单页访问趋势'}
                </div>
                <TrendAreaChart
                  labels={data.series.map((s) => s.label)}
                  values={data.series.map((s) => s.pv)}
                  seriesName={en ? 'Pageviews' : '浏览量'}
                  height={190}
                />
              </div>

              {/* Page Web Vitals */}
              {(data.vitals.lcp || data.vitals.inp || data.vitals.cls || data.vitals.ttfb) && (
                <div className="rounded-xl border border-[var(--bz-border)] p-4">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--bz-ink)] mb-3">
                    <Gauge className="w-4 h-4 text-[var(--bz-accent)]" />
                    Core Web Vitals (p75)
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                    {[
                      { k: 'LCP', v: data.vitals.lcp ? `${data.vitals.lcp}ms` : '—' },
                      { k: 'INP', v: data.vitals.inp ? `${data.vitals.inp}ms` : '—' },
                      { k: 'CLS', v: data.vitals.cls !== null ? String(data.vitals.cls) : '—' },
                      { k: 'TTFB', v: data.vitals.ttfb ? `${data.vitals.ttfb}ms` : '—' },
                    ].map((item) => (
                      <div key={item.k} className="rounded-lg bg-[var(--bz-surface-hover)] py-2 px-1">
                        <div className="text-[10px] font-semibold text-[var(--bz-ink-3)]">{item.k}</div>
                        <div className="text-xs font-bold text-[var(--bz-ink)] mt-0.5">{item.v}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Sources driving traffic to this page */}
              <div>
                <h3 className="text-xs font-semibold text-[var(--bz-ink)] mb-2">
                  {en ? 'Top Sources for This Page' : '本页主要引流来源'}
                </h3>
                <BreakdownBarList
                  items={data.topSources.map((s) => ({
                    key: s.key,
                    label: s.label,
                    icon: <ReferrerIcon host={s.key} size={14} />,
                    value: s.pv,
                    share: s.share,
                  }))}
                  maxItems={6}
                />
              </div>

              {/* Regions & Devices */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--bz-ink)] mb-2">
                    {en ? 'Top Regions' : '访客地域'}
                  </h3>
                <BreakdownBarList
                  items={data.topRegions.map((r) => ({
                    key: r.key,
                    label: r.label,
                    value: r.pv,
                    share: r.share,
                  }))}
                  activeKey={filters.region}
                  onSelect={(r) => setFilter('region', r.key)}
                  maxItems={5}
                />
              </div>
              <div>
                <h3 className="text-xs font-semibold text-[var(--bz-ink)] mb-2">
                  {en ? 'Devices' : '访问设备'}
                </h3>
                <BreakdownBarList
                  items={data.devices.map((d) => ({
                    key: d.key,
                    label: deviceLabel(d.key, lang),
                    icon: <DeviceIcon type={d.key} size={14} className="text-[var(--bz-ink-2)]" />,
                    value: d.pv,
                    share: d.share,
                  }))}
                  activeKey={filters.device}
                  onSelect={(d) => setFilter('device', d.key)}
                  maxItems={4}
                />
              </div>
            </div>
          </div>
          )}
        </div>
      </aside>
    </div>
  );
}
