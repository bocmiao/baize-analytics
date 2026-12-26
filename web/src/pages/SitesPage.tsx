import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  ExternalLink,
  FolderKanban,
  Globe,
  LayoutGrid,
  Layers,
  List,
  Plus,
  Search,
  Settings,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import type { SiteWithSummary } from '@shared/types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import {
  AnimatedNumber,
  Badge,
  Card,
  EmptyState,
  SegmentedTabs,
  SortableTh,
  Sparkline,
} from '@/components/ui/Primitives';
import { formatNumber } from '@/lib/format';

type PortfolioTab = 'table' | 'groups' | 'cards';
type SiteSortKey = 'name' | 'domain' | 'todayIps' | 'todayPv' | 'todayUv';

export function SitesPage({ onOpenAddSite }: { onOpenAddSite: () => void }) {
  const {
    sites,
    portfolio,
    setActiveSiteId,
    setPage,
    openSiteSettings,
    refreshSites,
    user,
    notify,
  } = useApp();

  const hasRealSites = useMemo(() => sites.some((s) => !s.config.isDemo), [sites]);
  const hasDemoSites = useMemo(() => sites.some((s) => Boolean(s.config.isDemo)), [sites]);

  const [viewMode, setViewMode] = useState<PortfolioTab>('table');
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState<string>('ALL');
  const [excludeDemoTotals, setExcludeDemoTotals] = useState<boolean>(true);
  const [sortBy, setSortBy] = useState<SiteSortKey>('todayPv');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [copiedId, setCopiedId] = useState('');
  const [seeding, setSeeding] = useState(false);

  const handleSort = (key: SiteSortKey) => {
    if (sortBy === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(key);
      setSortDir(key === 'name' || key === 'domain' ? 'asc' : 'desc');
    }
  };

  async function handleSeedDemo() {
    setSeeding(true);
    try {
      const res = await apiFetch<{ site: { id: string }; eventsCreated: number }>('/api/sites/demo', {
        method: 'POST',
        body: {},
      });
      await refreshSites();
      setActiveSiteId(res.site.id);
      notify(`已生成演示站点（含 ${res.eventsCreated.toLocaleString()} 条模拟访问事件）`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '生成失败', 'error');
    } finally {
      setSeeding(false);
    }
  }

  function copySiteId(id: string) {
    void navigator.clipboard?.writeText(id);
    setCopiedId(id);
    notify(`统计 ID (${id}) 已复制`, 'success');
    setTimeout(() => setCopiedId(''), 1600);
  }

  function openSiteReport(siteId: string) {
    setActiveSiteId(siteId);
    setPage('overview');
  }

  // Collect all unique group tags across sites
  const allTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sites) {
      for (const t of s.tags) {
        map.set(t, (map.get(t) ?? 0) + 1);
      }
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [sites]);

  // Filter & sort sites for display
  const filteredSites = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sites
      .filter((s) => {
        if (tagFilter === 'PROD_ONLY' && s.config.isDemo) return false;
        if (tagFilter !== 'ALL' && tagFilter !== 'PROD_ONLY' && !s.tags.includes(tagFilter)) {
          return false;
        }
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.domain.toLowerCase().includes(q) ||
          s.id.toLowerCase().includes(q) ||
          s.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .slice()
      .sort((a, b) => {
        // Put production sites above demo sites when tied on 0 traffic
        const factor = sortDir === 'desc' ? -1 : 1;
        if (sortBy === 'name') return a.name.localeCompare(b.name, 'zh-CN') * factor;
        if (sortBy === 'domain') return a.domain.localeCompare(b.domain) * factor;
        const diff = ((a[sortBy] ?? 0) - (b[sortBy] ?? 0)) * factor;
        if (diff !== 0) return diff;
        if (Boolean(a.config.isDemo) !== Boolean(b.config.isDemo)) {
          return a.config.isDemo ? 1 : -1;
        }
        return (b.month?.pv ?? 0) - (a.month?.pv ?? 0);
      });
  }, [sites, search, tagFilter, sortBy, sortDir]);

  // Grand Totals calculation (Today / Yesterday / Month)
  const shouldExcludeDemo = excludeDemoTotals && hasRealSites && hasDemoSites && tagFilter !== '官方演示';
  const totalsPool = useMemo(
    () =>
      shouldExcludeDemo
        ? filteredSites.filter((s) => !s.config.isDemo)
        : filteredSites,
    [filteredSites, shouldExcludeDemo],
  );

  const totals = useMemo(() => {
    const sum = {
      today: { ip: 0, pv: 0, uv: 0 },
      yesterday: { ip: 0, pv: 0, uv: 0 },
      month: { ip: 0, pv: 0, uv: 0 },
      online: 0,
    };
    for (const s of totalsPool) {
      sum.today.ip += s.todayIps ?? 0;
      sum.today.pv += s.todayPv ?? 0;
      sum.today.uv += s.todayUv ?? 0;
      sum.yesterday.ip += s.yesterday?.ip ?? 0;
      sum.yesterday.pv += s.yesterday?.pv ?? 0;
      sum.yesterday.uv += s.yesterday?.uv ?? 0;
      sum.month.ip += s.month?.ip ?? 0;
      sum.month.pv += s.month?.pv ?? 0;
      sum.month.uv += s.month?.uv ?? 0;
      sum.online += s.activeVisitors ?? 0;
    }
    return sum;
  }, [totalsPool]);

  const installedCount = useMemo(
    () => sites.filter((s) => s.installed || s.config.isDemo).length,
    [sites],
  );
  const prodCount = useMemo(() => sites.filter((s) => !s.config.isDemo).length, [sites]);

  // Grouped aggregation for "应用分组" view
  const groupedSummaries = useMemo(() => {
    const groups = new Map<
      string,
      {
        name: string;
        sites: SiteWithSummary[];
        todayPv: number;
        todayUv: number;
        todayIps: number;
        yesterdayPv: number;
        monthPv: number;
      }
    >();

    for (const s of sites) {
      const labels = s.config.isDemo
        ? ['演示站点']
        : s.tags.length
          ? s.tags
          : ['未分组站点'];
      for (const label of labels) {
        const g = groups.get(label) ?? {
          name: label,
          sites: [],
          todayPv: 0,
          todayUv: 0,
          todayIps: 0,
          yesterdayPv: 0,
          monthPv: 0,
        };
        g.sites.push(s);
        g.todayPv += s.todayPv ?? 0;
        g.todayUv += s.todayUv ?? 0;
        g.todayIps += s.todayIps ?? 0;
        g.yesterdayPv += s.yesterday?.pv ?? 0;
        g.monthPv += s.month?.pv ?? 0;
        groups.set(label, g);
      }
    }
    return [...groups.values()].sort((a, b) => b.todayPv - a.todayPv || b.monthPv - a.monthPv);
  }, [sites]);

  if (!sites.length) {
    return (
      <Card>
        <EmptyState
          title="还没有接入任何应用或站点"
          description="添加你的第一个网站并粘贴一行统计代码，或者先生成演示站点体验完整功能。"
          icon={<Globe className="w-6 h-6" />}
          action={
            <div className="flex items-center gap-3">
              <button type="button" onClick={onOpenAddSite} className="bz-btn-primary text-xs">
                <Plus className="w-4 h-4" /> 添加应用统计
              </button>
              {user?.isAdmin && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={() => void handleSeedDemo()}
                  className="bz-btn-secondary text-xs"
                >
                  <Sparkles className="w-4 h-4" /> 生成演示站
                </button>
              )}
            </div>
          }
        />
      </Card>
    );
  }

  const dbSizeMb = portfolio ? (portfolio.dbSizeBytes / 1024 / 1024).toFixed(2) : '—';
  const installRatioPct = Math.round((installedCount / Math.max(sites.length, 1)) * 100);

  return (
    <div className="space-y-5">
      {/* Top Sub-Navigation & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={viewMode}
          onChange={setViewMode}
          options={[
            { value: 'table', label: '我的站点汇总', badge: sites.length },
            { value: 'groups', label: '应用分组汇总', badge: groupedSummaries.length },
            { value: 'cards', label: '趋势卡片视图' },
          ]}
        />

        {user?.isAdmin && (
          <div className="flex items-center gap-2">
            {!hasDemoSites && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedDemo()}
                className="bz-btn-secondary text-xs py-2"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--bz-accent)]" />
                {seeding ? '正在生成…' : '生成演示站'}
              </button>
            )}
            <button type="button" onClick={onOpenAddSite} className="bz-btn-primary text-xs py-2 px-4">
              <Plus className="w-4 h-4" />
              添加站点统计
            </button>
          </div>
        )}
      </div>

      {/* Top 2 Hero Portfolio Summary Cards (51.LA v6 layout rhythm + Self-Hosted NAS Telemetry) */}
      <div className="grid md:grid-cols-2 gap-4">
        <Card
          padding="p-5"
          className="relative overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 w-44 h-44 rounded-full opacity-55 dark:opacity-25 blur-2xl"
            style={{ background: 'radial-gradient(circle, rgba(11,105,255,0.22), transparent 70%)' }}
          />
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                style={{
                  background: 'linear-gradient(135deg, rgba(11,105,255,0.14), rgba(6,182,212,0.18))',
                  color: 'var(--bz-accent)',
                }}
              >
                <Layers className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--bz-ink-2)]">
                  接入站点矩阵（自托管无数量上限）
                </div>
                <div className="flex items-baseline gap-3 mt-1">
                  <span className="text-3xl font-extrabold tracking-tight tabular-nums text-[var(--bz-ink)]">
                    <AnimatedNumber value={sites.length} />
                  </span>
                  <span className="text-xs text-[var(--bz-ink-3)]">
                    正式站点 <strong className="text-[var(--bz-ink)]">{prodCount}</strong> 个 · 代码就绪{' '}
                    <strong className="text-[var(--bz-teal)]">{installedCount}</strong>/{sites.length}
                  </span>
                </div>
              </div>
            </div>

            <Badge tone={totals.online > 0 ? 'teal' : 'neutral'}>
              {totals.online > 0 && <span className="bz-live-dot mr-0.5" />}
              当前总在线 {totals.online} 人
            </Badge>
          </div>

          <div className="relative z-10 mt-4 space-y-1.5">
            <div className="h-2 rounded-full bg-[var(--bz-surface-muted)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.max(8, installRatioPct)}%`,
                  background: 'linear-gradient(90deg, #0b69ff 0%, #0d9488 100%)',
                }}
              />
            </div>
          </div>
        </Card>

        <Card padding="p-5" className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 w-44 h-44 rounded-full opacity-55 dark:opacity-25 blur-2xl"
            style={{ background: 'radial-gradient(circle, rgba(13,148,136,0.22), transparent 70%)' }}
          />
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                style={{
                  background: 'linear-gradient(135deg, rgba(13,148,136,0.14), rgba(11,105,255,0.14))',
                  color: 'var(--bz-teal)',
                }}
              >
                <TrendingUp className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--bz-ink-2)]">
                  本月累计统计流量 (PV) · 永久零额度限制
                </div>
                <div className="flex items-baseline gap-3 mt-1">
                  <span className="text-3xl font-extrabold tracking-tight tabular-nums text-[var(--bz-ink)]">
                    <AnimatedNumber value={totals.month.pv} formatter={(n) => formatNumber(Math.round(n))} />
                  </span>
                  <span className="text-xs text-[var(--bz-ink-3)] tabular-nums">
                    今日 <strong className="text-[var(--bz-ink)]">{formatNumber(totals.today.pv)}</strong> PV ·{' '}
                    <strong className="text-[var(--bz-ink)]">{formatNumber(totals.today.ip)}</strong> IP
                  </span>
                </div>
              </div>
            </div>

            <Badge tone="accent">
              <Database className="w-3 h-3" />
              SSD 库 {dbSizeMb} MB
            </Badge>
          </div>

          <div className="relative z-10 mt-4">
            <div className="h-2 rounded-full bg-[var(--bz-surface-muted)] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: '100%',
                  background: 'linear-gradient(90deg, #0d9488 0%, #06b6d4 55%, #0b69ff 100%)',
                }}
              />
            </div>
          </div>
        </Card>
      </div>

      {/* ==================== 1. MATRIX SUMMARY TABLE VIEW ==================== */}
      {viewMode === 'table' && (
        <Card padding="p-0" className="overflow-hidden bz-tab-enter">
          {/* Toolbar inside Table Card */}
          <div className="px-5 py-4 border-b border-[var(--bz-border)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center flex-wrap gap-2">
              <div className="relative w-60">
                <Search className="w-3.5 h-3.5 text-[var(--bz-ink-3)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="请输入站点名称、域名或 ID…"
                  className="bz-input pl-8 pr-7 py-1.5 text-xs"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--bz-ink-3)] hover:text-[var(--bz-ink)]"
                    aria-label="清空搜索"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center flex-wrap gap-1.5">
                {[
                  { key: 'ALL', label: `全部 (${sites.length})` },
                  ...(hasRealSites && hasDemoSites ? [{ key: 'PROD_ONLY', label: `正式站点 (${prodCount})` }] : []),
                  ...allTags.map(([t, cnt]) => ({ key: t, label: `${t} (${cnt})` })),
                ].map((chip) => {
                  const active = tagFilter === chip.key;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={() => setTagFilter(chip.key)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[var(--bz-accent-soft)] text-[var(--bz-accent)] font-semibold'
                          : 'bg-[var(--bz-surface-muted)] text-[var(--bz-ink-2)] hover:text-[var(--bz-ink)]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {hasRealSites && hasDemoSites && tagFilter === 'ALL' && (
                <button
                  type="button"
                  onClick={() => setExcludeDemoTotals((v) => !v)}
                  className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                    excludeDemoTotals
                      ? 'border-[var(--bz-teal)]/40 bg-[var(--bz-teal-soft)] text-[var(--bz-teal)] font-semibold'
                      : 'border-[var(--bz-border-strong)] text-[var(--bz-ink-3)] hover:text-[var(--bz-ink)]'
                  }`}
                  title="避免演示站模拟数据混入你的真实网站总计"
                >
                  {excludeDemoTotals ? '✓ 总计已排除演示站' : '总计包含演示站'}
                </button>
              )}

              <div className="inline-flex rounded-lg p-0.5 bg-[var(--bz-surface-muted)] border border-[var(--bz-border)]">
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className="p-1.5 rounded-md bg-[var(--bz-surface)] text-[var(--bz-accent)] shadow-xs"
                  title="汇总列表视图"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className="p-1.5 rounded-md text-[var(--bz-ink-3)] hover:text-[var(--bz-ink)]"
                  title="卡片矩阵视图"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Summary Comparison Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--bz-border)] text-[11.5px] font-semibold text-[var(--bz-ink-3)] bg-[var(--bz-surface)]">
                  <SortableTh
                    label="站点名称"
                    sortKey="name"
                    currentKey={sortBy}
                    direction={sortDir}
                    onSort={handleSort}
                    align="left"
                    className="py-3 pl-5 pr-3"
                  />
                  <SortableTh
                    label="网站域名"
                    sortKey="domain"
                    currentKey={sortBy}
                    direction={sortDir}
                    onSort={handleSort}
                    align="left"
                    className="py-3 px-3"
                  />
                  <th className="py-3 px-3 whitespace-nowrap">统计 ID</th>
                  <th className="py-3 px-2.5 w-14 whitespace-nowrap" />
                  <SortableTh
                    label="IP数"
                    sortKey="todayIps"
                    currentKey={sortBy}
                    direction={sortDir}
                    onSort={handleSort}
                    className="py-3 px-3"
                  />
                  <SortableTh
                    label="浏览量 (PV)"
                    sortKey="todayPv"
                    currentKey={sortBy}
                    direction={sortDir}
                    onSort={handleSort}
                    className="py-3 px-3"
                  />
                  <SortableTh
                    label="访客数 (UV)"
                    sortKey="todayUv"
                    currentKey={sortBy}
                    direction={sortDir}
                    onSort={handleSort}
                    className="py-3 px-3"
                  />
                  <th className="py-3 px-3 text-center whitespace-nowrap hidden xl:table-cell">7日趋势</th>
                  <th className="py-3 px-3 whitespace-nowrap">代码安装状态</th>
                  <th className="py-3 pl-3 pr-5 text-right whitespace-nowrap">操作</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[var(--bz-border)] text-[13px] tabular-nums">
                {/* Pinned Grand Total Band (今日 / 昨日 / 本月) */}
                <tr
                  className="border-b-2 border-[var(--bz-border)]"
                  style={{
                    background: 'color-mix(in srgb, var(--bz-accent-soft) 32%, var(--bz-surface-hover))',
                  }}
                >
                  <td colSpan={3} className="py-3.5 pl-5 pr-3 align-middle">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[var(--bz-ink)]">总计</span>
                      <Badge tone="neutral">
                        {shouldExcludeDemo
                          ? `${totalsPool.length} 个正式站点`
                          : `共 ${totalsPool.length} 个站点`}
                      </Badge>
                    </div>
                  </td>
                  <td className="py-3 px-2.5 text-xs font-semibold space-y-1.5 whitespace-nowrap">
                    <div className="text-[var(--bz-ink)]">今日</div>
                    <div className="text-[var(--bz-ink-2)] font-normal">昨日</div>
                    <div className="text-[var(--bz-accent)]">本月</div>
                  </td>
                  <td className="py-3 px-3 text-right space-y-1.5">
                    <div className="font-bold text-[var(--bz-ink)]">{formatNumber(totals.today.ip)}</div>
                    <div className="text-xs text-[var(--bz-ink-2)]">{formatNumber(totals.yesterday.ip)}</div>
                    <div className="text-xs font-bold text-[var(--bz-ink)]">{formatNumber(totals.month.ip)}</div>
                  </td>
                  <td className="py-3 px-3 text-right space-y-1.5">
                    <div className="font-bold text-[var(--bz-ink)]">{formatNumber(totals.today.pv)}</div>
                    <div className="text-xs text-[var(--bz-ink-2)]">{formatNumber(totals.yesterday.pv)}</div>
                    <div className="text-xs font-bold text-[var(--bz-accent)]">{formatNumber(totals.month.pv)}</div>
                  </td>
                  <td className="py-3 px-3 text-right space-y-1.5">
                    <div className="font-bold text-[var(--bz-ink)]">{formatNumber(totals.today.uv)}</div>
                    <div className="text-xs text-[var(--bz-ink-2)]">{formatNumber(totals.yesterday.uv)}</div>
                    <div className="text-xs font-bold text-[var(--bz-ink)]">{formatNumber(totals.month.uv)}</div>
                  </td>
                  <td className="hidden xl:table-cell" />
                  <td colSpan={2} className="py-3 pr-5 text-right text-xs text-[var(--bz-ink-3)] align-middle">
                    {portfolio && portfolio.totalBotsFiltered > 0 && (
                      <span>已自动过滤 {formatNumber(portfolio.totalBotsFiltered)} 次爬虫抓取</span>
                    )}
                  </td>
                </tr>

                {/* Individual Site Rows (今日 / 昨日 stacked metrics) */}
                {filteredSites.map((site) => {
                  const shortId = site.id.length > 14 ? `${site.id.slice(0, 12)}…` : site.id;
                  return (
                    <tr
                      key={site.id}
                      onClick={() => openSiteReport(site.id)}
                      className="group cursor-pointer hover:bg-[var(--bz-surface-hover)] transition-colors"
                    >
                      {/* Site Name */}
                      <td className="py-3.5 pl-5 pr-3 align-middle">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 bg-gradient-to-br from-[#0b69ff] to-[#06b6d4] text-white shadow-xs">
                            {site.name.slice(0, 1).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-[var(--bz-ink)] group-hover:text-[var(--bz-accent)] transition-colors truncate max-w-[180px]">
                                {site.name}
                              </span>
                              {site.config.isDemo && <Badge tone="amber">演示</Badge>}
                              {site.activeVisitors > 0 && (
                                <Badge tone="teal">
                                  <span className="bz-live-dot mr-0.5" />
                                  {site.activeVisitors}
                                </Badge>
                              )}
                            </div>
                            {site.tags.length > 0 && (
                              <div className="text-[11px] text-[var(--bz-ink-3)] truncate mt-0.5">
                                {site.tags.join(' · ')}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Domain */}
                      <td className="py-3.5 px-3 align-middle">
                        <div className="inline-flex items-center gap-1 font-mono text-xs text-[var(--bz-ink-2)]">
                          <span className="truncate max-w-[170px]" title={site.domain}>
                            {site.domain}
                          </span>
                          <a
                            href={`https://${site.domain}`}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="opacity-0 group-hover:opacity-100 p-0.5 text-[var(--bz-ink-3)] hover:text-[var(--bz-accent)] transition-opacity"
                            title={`访问 https://${site.domain}`}
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </td>

                      {/* Statistical Site ID */}
                      <td className="py-3.5 px-3 align-middle" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => copySiteId(site.id)}
                          className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--bz-ink-3)] hover:text-[var(--bz-ink)] transition-colors"
                          title={`点击复制完整统计 ID: ${site.id}`}
                        >
                          <span>{shortId}</span>
                          {copiedId === site.id ? (
                            <Check className="w-3 h-3 text-[var(--bz-teal)]" />
                          ) : (
                            <Copy className="w-3 h-3 opacity-0 group-hover:opacity-75 transition-opacity" />
                          )}
                        </button>
                      </td>

                      {/* Period Labels: 今日 / 昨日 */}
                      <td className="py-3.5 px-2.5 text-xs space-y-1.5 align-middle whitespace-nowrap">
                        <div className="font-medium text-[var(--bz-ink-2)]">今日</div>
                        <div className="text-[var(--bz-ink-3)]">昨日</div>
                      </td>

                      {/* IP Count */}
                      <td className="py-3.5 px-3 text-right space-y-1.5 align-middle">
                        <div className="font-bold text-[var(--bz-ink)]">
                          {formatNumber(site.todayIps ?? 0)}
                        </div>
                        <div className="text-xs text-[var(--bz-ink-3)]">
                          {formatNumber(site.yesterday?.ip ?? 0)}
                        </div>
                      </td>

                      {/* Pageviews (PV) */}
                      <td className="py-3.5 px-3 text-right space-y-1.5 align-middle">
                        <div className="font-bold text-[var(--bz-ink)] inline-flex items-center justify-end gap-0.5">
                          {site.todayPv > (site.yesterday?.pv ?? 0) && (site.yesterday?.pv ?? 0) > 0 && (
                            <ArrowUpRight className="w-3 h-3 text-[var(--bz-teal)]" />
                          )}
                          <span>{formatNumber(site.todayPv ?? 0)}</span>
                        </div>
                        <div className="text-xs text-[var(--bz-ink-3)]">
                          {formatNumber(site.yesterday?.pv ?? 0)}
                        </div>
                      </td>

                      {/* Unique Visitors (UV) */}
                      <td className="py-3.5 px-3 text-right space-y-1.5 align-middle">
                        <div className="font-bold text-[var(--bz-ink)]">
                          {formatNumber(site.todayUv ?? 0)}
                        </div>
                        <div className="text-xs text-[var(--bz-ink-3)]">
                          {formatNumber(site.yesterday?.uv ?? 0)}
                        </div>
                      </td>

                      {/* 7-Day Sparkline */}
                      <td className="py-3.5 px-3 text-center align-middle hidden xl:table-cell">
                        <div className="inline-flex justify-center">
                          <Sparkline data={site.sparkline} width={60} height={22} />
                        </div>
                      </td>

                      {/* Tracker Installation Status */}
                      <td className="py-3.5 px-3 align-middle whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        {site.installed ? (
                          <span
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--bz-teal)] whitespace-nowrap"
                            title={
                              site.lastEventAt
                                ? `最近上报时间：${new Date(site.lastEventAt).toLocaleString('zh-CN')}`
                                : '已接收统计事件'
                            }
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>安装成功</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openSiteSettings(site.id, 'general')}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--bz-amber)] hover:underline"
                          >
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>待安装代码</span>
                          </button>
                        )}
                      </td>

                      {/* Quick Operations (查看报表 / 配置 / 分享) */}
                      <td
                        className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap align-middle"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-3 text-xs font-medium text-[var(--bz-accent)]">
                          <button
                            type="button"
                            onClick={() => openSiteReport(site.id)}
                            className="hover:underline"
                          >
                            查看报表
                          </button>
                          <button
                            type="button"
                            onClick={() => openSiteSettings(site.id, 'general')}
                            className="hover:underline"
                          >
                            配置
                          </button>
                          <button
                            type="button"
                            onClick={() => openSiteSettings(site.id, 'shares')}
                            className="hover:underline"
                          >
                            分享
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {filteredSites.length === 0 && (
              <div className="py-12 text-center text-xs text-[var(--bz-ink-3)]">
                没有匹配「{search}」的站点记录
              </div>
            )}
          </div>
        </Card>
      )}

      {/* ==================== 2. GROUP AGGREGATION VIEW ==================== */}
      {viewMode === 'groups' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 bz-tab-enter">
          {groupedSummaries.map((g) => (
            <Card
              key={g.name}
              className="flex flex-col justify-between gap-4 hover:border-[var(--bz-accent)]/45 transition-all"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-9 h-9 rounded-xl flex items-center justify-center"
                    style={{ background: 'var(--bz-accent-soft)', color: 'var(--bz-accent)' }}
                  >
                    <FolderKanban className="w-4 h-4" />
                  </span>
                  <div>
                    <div className="text-sm font-bold text-[var(--bz-ink)]">{g.name}</div>
                    <div className="text-xs text-[var(--bz-ink-3)]">包含 {g.sites.length} 个站点</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (g.name !== '未分组站点' && g.name !== '演示站点') {
                      setTagFilter(g.name);
                    }
                    setViewMode('table');
                  }}
                  className="bz-btn-ghost text-xs text-[var(--bz-accent)]"
                >
                  查看明细 <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl p-3 bg-[var(--bz-surface-hover)] border border-[var(--bz-border)] text-xs tabular-nums">
                <div>
                  <div className="text-[var(--bz-ink-3)]">今日 IP</div>
                  <div className="text-base font-bold text-[var(--bz-ink)] mt-0.5">
                    {formatNumber(g.todayIps)}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--bz-ink-3)]">今日 PV</div>
                  <div className="text-base font-bold text-[var(--bz-ink)] mt-0.5">
                    {formatNumber(g.todayPv)}
                  </div>
                </div>
                <div>
                  <div className="text-[var(--bz-ink-3)]">本月 PV</div>
                  <div className="text-base font-bold text-[var(--bz-accent)] mt-0.5">
                    {formatNumber(g.monthPv)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {g.sites.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => openSiteReport(s.id)}
                    className="rounded-lg border border-[var(--bz-border)] px-2.5 py-1 text-xs text-[var(--bz-ink-2)] hover:border-[var(--bz-accent)] hover:text-[var(--bz-accent)] transition-colors"
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* ==================== 3. BENTO CARDS VIEW ==================== */}
      {viewMode === 'cards' && (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5 bz-tab-enter">
          {filteredSites.map((site) => (
            <Card
              key={site.id}
              className="flex flex-col justify-between gap-4 hover:border-[var(--bz-accent)]/50 transition-all"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 bg-gradient-to-br from-[#0b69ff] to-[#06b6d4] text-white">
                    {site.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[15px] font-bold text-[var(--bz-ink)] truncate">
                      {site.name}
                    </div>
                    <div className="text-xs text-[var(--bz-ink-3)] font-mono truncate">
                      {site.domain}
                    </div>
                  </div>
                </div>
                {site.activeVisitors > 0 ? (
                  <Badge tone="teal">
                    <span className="bz-live-dot mr-0.5" />
                    {site.activeVisitors} 在线
                  </Badge>
                ) : site.installed ? (
                  <Badge tone="teal">安装成功</Badge>
                ) : (
                  <Badge tone="amber">待接入</Badge>
                )}
              </div>

              <div className="flex items-end justify-between gap-3 py-2.5 border-y border-[var(--bz-border)]">
                <div className="grid grid-cols-3 gap-4 tabular-nums">
                  <div>
                    <div className="text-[11px] text-[var(--bz-ink-3)]">今日 IP</div>
                    <div className="text-base font-bold text-[var(--bz-ink)] mt-0.5">
                      {formatNumber(site.todayIps ?? 0)}
                    </div>
                    <div className="text-[10.5px] text-[var(--bz-ink-3)]">
                      昨 {formatNumber(site.yesterday?.ip ?? 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--bz-ink-3)]">今日 PV</div>
                    <div className="text-base font-bold text-[var(--bz-ink)] mt-0.5">
                      {formatNumber(site.todayPv ?? 0)}
                    </div>
                    <div className="text-[10.5px] text-[var(--bz-ink-3)]">
                      昨 {formatNumber(site.yesterday?.pv ?? 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--bz-ink-3)]">本月 PV</div>
                    <div className="text-base font-bold text-[var(--bz-accent)] mt-0.5">
                      {formatNumber(site.month?.pv ?? 0)}
                    </div>
                    <div className="text-[10.5px] text-[var(--bz-ink-3)]">
                      {formatNumber(site.month?.uv ?? 0)} UV
                    </div>
                  </div>
                </div>
                <Sparkline data={site.sparkline} />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {site.config.isDemo && <Badge tone="amber">演示站</Badge>}
                  {site.tags.slice(0, 2).map((tag) => (
                    <Badge key={tag} tone="neutral">
                      {tag}
                    </Badge>
                  ))}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openSiteSettings(site.id, 'general')}
                    className="bz-btn-ghost p-2"
                    title="站点设置"
                  >
                    <Settings className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openSiteReport(site.id)}
                    className="bz-btn-primary py-1.5 px-3 text-xs"
                  >
                    查看报表
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
