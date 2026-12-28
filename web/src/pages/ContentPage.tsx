import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  FolderTree,
  Gauge,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { BreakdownItem, DirectoryRule, ScrollDepthResponse, VitalsResponse } from '@shared/types';
import { apiFetch, buildQuery } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  FormField,
  LoadingSkeleton,
  SegmentedTabs,
  SortableTh,
} from '@/components/ui/Primitives';
import { formatDuration, formatNumber, formatPercent } from '@/lib/format';

export function ContentPage() {
  const { activeSite, from, to, filters, setFilter, setInspectedPath, refreshTick, lang, notify } = useApp();
  const [tab, setTab] = useState<'pages' | 'scroll' | 'directories' | 'links' | 'vitals'>('pages');
  const [pageMode, setPageMode] = useState<'page' | 'entry' | 'exit'>('page');
  const [linkMode, setLinkMode] = useState<'notFound' | 'outbound' | 'download'>('notFound');
  const [searchPath, setSearchPath] = useState('');

  const [items, setItems] = useState<BreakdownItem[]>([]);
  const [itemsReady, setItemsReady] = useState(false);
  const [rules, setRules] = useState<DirectoryRule[]>([]);
  const [vitals, setVitals] = useState<VitalsResponse | null>(null);
  const [scrollDepth, setScrollDepth] = useState<ScrollDepthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<'pv' | 'uv' | 'sessions' | 'share' | 'bounceRate' | 'avgDuration'>('pv');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [scrollSortBy, setScrollSortBy] = useState<'pageviews' | 'r25' | 'r50' | 'r75' | 'r100'>('pageviews');
  const [scrollSortDir, setScrollSortDir] = useState<'asc' | 'desc'>('desc');

  const handleSort = (key: typeof sortBy) => {
    if (sortBy === key) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortBy(key);
      setSortDir('desc');
    }
  };

  const handleScrollSort = (key: typeof scrollSortBy) => {
    if (scrollSortBy === key) setScrollSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setScrollSortBy(key);
      setScrollSortDir('desc');
    }
  };

  const [ruleName, setRuleName] = useState('');
  const [rulePrefix, setRulePrefix] = useState('');

  useEffect(() => {
    if (!activeSite) return;
    setLoading(true);
    if (tab === 'vitals') {
      const qs = buildQuery({ from, to, ...filters });
      apiFetch<VitalsResponse>(`/api/sites/${activeSite.id}/analytics/vitals${qs}`)
        .then(setVitals)
        .finally(() => setLoading(false));
    } else if (tab === 'scroll') {
      const qs = buildQuery({ from, to });
      apiFetch<ScrollDepthResponse>(`/api/sites/${activeSite.id}/scroll-depth${qs}`)
        .then(setScrollDepth)
        .finally(() => setLoading(false));
    } else if (tab === 'directories') {
      const qs = buildQuery({ from, to, dimension: 'directory', ...filters });
      Promise.all([
        apiFetch<{ items: BreakdownItem[] }>(`/api/sites/${activeSite.id}/analytics/breakdown${qs}`),
        apiFetch<{ rules: DirectoryRule[] }>(`/api/sites/${activeSite.id}/directories`),
      ])
        .then(([bd, r]) => {
          setItems(bd.items);
          setRules(r.rules);
          setItemsReady(true);
        })
        .finally(() => setLoading(false));
    } else {
      const dimension = tab === 'pages' ? pageMode : linkMode;
      const qs = buildQuery({ from, to, dimension, limit: 100, ...filters });
      apiFetch<{ items: BreakdownItem[] }>(`/api/sites/${activeSite.id}/analytics/breakdown${qs}`)
        .then((res) => {
          setItems(res.items);
          setItemsReady(true);
        })
        .finally(() => setLoading(false));
    }
  }, [activeSite, tab, pageMode, linkMode, from, to, filters, refreshTick]);

  const sortedPageItems = useMemo(() => {
    const q = searchPath.trim().toLowerCase();
    const filtered = items.filter((i) => !q || i.key.toLowerCase().includes(q));
    const factor = sortDir === 'desc' ? -1 : 1;
    return filtered.slice().sort((a, b) => (a[sortBy] - b[sortBy]) * factor);
  }, [items, searchPath, sortBy, sortDir]);

  const sortedScrollPages = useMemo(() => {
    if (!scrollDepth) return [];
    const factor = scrollSortDir === 'desc' ? -1 : 1;
    return scrollDepth.byPage
      .slice()
      .sort((a, b) => (a[scrollSortBy] - b[scrollSortBy]) * factor);
  }, [scrollDepth, scrollSortBy, scrollSortDir]);

  if (!activeSite) return null;

  async function addDirectoryRule(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/api/sites/${activeSite!.id}/directories`, {
        method: 'POST',
        body: { name: ruleName, prefix: rulePrefix },
      });
      setRuleName('');
      setRulePrefix('');
      notify('目录规则已添加', 'success');
      const [bd, r] = await Promise.all([
        apiFetch<{ items: BreakdownItem[] }>(
          `/api/sites/${activeSite!.id}/analytics/breakdown${buildQuery({ from, to, dimension: 'directory', ...filters })}`,
        ),
        apiFetch<{ rules: DirectoryRule[] }>(`/api/sites/${activeSite!.id}/directories`),
      ]);
      setItems(bd.items);
      setRules(r.rules);
    } catch (err) {
      notify(err instanceof Error ? err.message : '添加失败', 'error');
    }
  }

  async function deleteDirectoryRule(id: string) {
    await apiFetch(`/api/sites/${activeSite!.id}/directories/${id}`, { method: 'DELETE' });
    setRules((prev) => prev.filter((r) => r.id !== id));
    notify('规则已移除', 'info');
  }

  const vitalDescriptions: Record<string, { label: string; unit: string; target: string }> = {
    LCP: { label: '最大内容绘制', unit: 'ms', target: '≤ 2500 ms' },
    INP: { label: '交互延迟响应', unit: 'ms', target: '≤ 200 ms' },
    CLS: { label: '累积布局偏移', unit: '', target: '≤ 0.10' },
    TTFB: { label: '首字节时间', unit: 'ms', target: '≤ 800 ms' },
    FCP: { label: '首次内容绘制', unit: 'ms', target: '≤ 1800 ms' },
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'pages', label: '页面与出入口' },
            { value: 'scroll', label: '阅读完读率' },
            { value: 'directories', label: '内容目录分组' },
            { value: 'links', label: '404 / 外链 / 下载' },
            { value: 'vitals', label: 'Core Web Vitals 性能' },
          ]}
        />

        {tab === 'pages' && (
          <SegmentedTabs
            size="sm"
            value={pageMode}
            onChange={setPageMode}
            options={[
              { value: 'page', label: '全部页面' },
              { value: 'entry', label: '入口落地页' },
              { value: 'exit', label: '退出页面' },
            ]}
          />
        )}

        {tab === 'links' && (
          <SegmentedTabs
            size="sm"
            value={linkMode}
            onChange={setLinkMode}
            options={[
              { value: 'notFound', label: '404 失效页' },
              { value: 'outbound', label: '出站外链' },
              { value: 'download', label: '文件下载' },
            ]}
          />
        )}
      </div>

      {loading &&
        ((tab === 'vitals' && !vitals) ||
          (tab === 'scroll' && !scrollDepth) ||
          ((tab === 'pages' || tab === 'directories' || tab === 'links') && !itemsReady)) && (
          <Card>
            <LoadingSkeleton rows={6} />
          </Card>
        )}

      {tab === 'pages' && itemsReady && (
        <Card className={`bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <CardHeader
            title={pageMode === 'entry' ? '入口落地页表现' : pageMode === 'exit' ? '页面退出排行' : '受访页面全景'}
            subtitle="点击表头可按任意指标排序 · 点击行展开单页深度洞察抽屉"
            icon={<FileText className="w-4 h-4" />}
            action={
              <div className="relative w-56">
                <Search className="w-3.5 h-3.5 text-[var(--bz-ink-3)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={searchPath}
                  onChange={(e) => setSearchPath(e.target.value)}
                  placeholder="搜索路径…"
                  className="bz-input pl-8 pr-7 py-1.5 text-xs font-mono"
                />
                {searchPath && (
                  <button
                    type="button"
                    onClick={() => setSearchPath('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--bz-ink-3)] hover:text-[var(--bz-ink)]"
                    aria-label="清空搜索"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            }
          />
          {sortedPageItems.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--bz-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--bz-ink-3)]">
                    <th className="py-2.5 pr-4">页面路径</th>
                    <SortableTh label="浏览量 (PV)" sortKey="pv" currentKey={sortBy} direction={sortDir} onSort={handleSort} className="py-2.5 px-3" />
                    <SortableTh label="独立访客 (UV)" sortKey="uv" currentKey={sortBy} direction={sortDir} onSort={handleSort} className="py-2.5 px-3" />
                    <SortableTh label="会话数" sortKey="sessions" currentKey={sortBy} direction={sortDir} onSort={handleSort} className="py-2.5 px-3" />
                    <SortableTh label="占比" sortKey="share" currentKey={sortBy} direction={sortDir} onSort={handleSort} className="py-2.5 px-3" />
                    <SortableTh label="跳出率" sortKey="bounceRate" currentKey={sortBy} direction={sortDir} onSort={handleSort} className="py-2.5 px-3" />
                    <SortableTh label="平均停留" sortKey="avgDuration" currentKey={sortBy} direction={sortDir} onSort={handleSort} className="py-2.5 px-3" />
                    <th className="py-2.5 pl-2 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bz-border)] text-[13px] tabular-nums">
                  {sortedPageItems.map((item) => (
                    <tr
                      key={item.key}
                      onClick={() => setInspectedPath(item.key)}
                      className={`cursor-pointer transition-colors ${
                        filters.path === item.key
                          ? 'bg-[var(--bz-accent-soft)]/35'
                          : 'hover:bg-[var(--bz-surface-hover)]'
                      }`}
                    >
                      <td className="py-2.5 pr-4 max-w-[360px]">
                        <div className="font-mono text-xs text-[var(--bz-ink)] truncate">
                          {item.key === '/' ? '/ (首页)' : item.key}
                        </div>
                        {item.extra?.title && (
                          <div className="text-[11px] text-[var(--bz-ink-3)] truncate mt-0.5">
                            {String(item.extra.title)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold">{formatNumber(item.pv)}</td>
                      <td className="py-2.5 px-3 text-right">{formatNumber(item.uv)}</td>
                      <td className="py-2.5 px-3 text-right">{formatNumber(item.sessions)}</td>
                      <td className="py-2.5 px-3 text-right">{item.share}%</td>
                      <td className="py-2.5 px-3 text-right">{formatPercent(item.bounceRate)}</td>
                      <td className="py-2.5 px-3 text-right">{formatDuration(item.avgDuration, lang)}</td>
                      <td className="py-2.5 pl-2 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setInspectedPath(item.key)}
                          className="bz-btn-ghost p-1 text-[var(--bz-ink-3)] hover:text-[var(--bz-accent)]"
                          title="单页洞察"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setFilter('path', item.key)}
                          className={`bz-btn-ghost p-1 ${
                            filters.path === item.key
                              ? 'text-[var(--bz-accent)]'
                              : 'text-[var(--bz-ink-3)] hover:text-[var(--bz-teal)]'
                          }`}
                          title="设为全局筛选"
                        >
                          <Filter className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="该条件下暂无页面数据" />
          )}
        </Card>
      )}

      {tab === 'scroll' && scrollDepth && (
        <div className={`space-y-5 bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <Card>
            <CardHeader
              title="全站页面阅读滚动深度 (25% → 100% 完读漏斗)"
              subtitle="基于读者真实滚动里程碑事件自动计算，衡量长文、教程与落地页的内容吸引力"
              icon={<BookOpenCheck className="w-4 h-4" />}
            />
            <div className="grid sm:grid-cols-4 gap-4 mt-2">
              {scrollDepth.overall.map((step) => (
                <div
                  key={step.depth}
                  className="rounded-xl border border-[var(--bz-border)] p-4 bg-[var(--bz-surface-hover)] space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--bz-ink-2)]">滚动至 {step.depth}%</span>
                    <Badge tone={step.depth === 100 ? 'teal' : 'accent'}>
                      {step.depth === 100 ? '完读' : '阅读中'}
                    </Badge>
                  </div>
                  <div className="text-2xl font-bold tabular-nums text-[var(--bz-ink)]">
                    {step.rate}%
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bz-surface-muted)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500 ease-out"
                      style={{
                        width: `${Math.min(100, step.rate)}%`,
                        background: step.depth === 100 ? 'var(--bz-teal)' : 'var(--bz-accent)',
                      }}
                    />
                  </div>
                  <div className="text-[11px] text-[var(--bz-ink-3)] tabular-nums">
                    {formatNumber(step.visitors)} 位访客到达此深度
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader title="分页面阅读完读率排行" subtitle="点击表头按完读率排序 · 点击文章查看单页深度洞察" />
            {sortedScrollPages.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--bz-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--bz-ink-3)]">
                      <th className="py-2.5 pr-4">页面路径</th>
                      <SortableTh label="浏览量" sortKey="pageviews" currentKey={scrollSortBy} direction={scrollSortDir} onSort={handleScrollSort} className="py-2.5 px-3" />
                      <SortableTh label="25% 到达" sortKey="r25" currentKey={scrollSortBy} direction={scrollSortDir} onSort={handleScrollSort} className="py-2.5 px-3" />
                      <SortableTh label="50% 过半" sortKey="r50" currentKey={scrollSortBy} direction={scrollSortDir} onSort={handleScrollSort} className="py-2.5 px-3" />
                      <SortableTh label="75% 深度" sortKey="r75" currentKey={scrollSortBy} direction={scrollSortDir} onSort={handleScrollSort} className="py-2.5 px-3" />
                      <SortableTh label="100% 完读率" sortKey="r100" currentKey={scrollSortBy} direction={scrollSortDir} onSort={handleScrollSort} className="py-2.5 pl-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--bz-border)] text-[13px] tabular-nums">
                    {sortedScrollPages.map((p) => (
                      <tr
                        key={p.path}
                        onClick={() => setInspectedPath(p.path)}
                        className="cursor-pointer hover:bg-[var(--bz-surface-hover)] transition-colors"
                      >
                        <td className="py-2.5 pr-4 font-mono text-xs text-[var(--bz-ink)]">{p.path}</td>
                        <td className="py-2.5 px-3 text-right font-semibold">{formatNumber(p.pageviews)}</td>
                        <td className="py-2.5 px-3 text-right">{p.r25}%</td>
                        <td className="py-2.5 px-3 text-right">{p.r50}%</td>
                        <td className="py-2.5 px-3 text-right">{p.r75}%</td>
                        <td className="py-2.5 pl-3 text-right">
                          <Badge tone={p.r100 >= 30 ? 'teal' : 'neutral'}>{p.r100}%</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="尚未采集到滚动深度样本" />
            )}
          </Card>
        </div>
      )}

      {tab === 'directories' && itemsReady && (
        <div className={`grid lg:grid-cols-12 gap-5 bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <Card className="lg:col-span-7">
            <CardHeader title="内容栏目 / 目录表现" icon={<FolderTree className="w-4 h-4" />} />
            {items.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--bz-border)] text-[11px] text-[var(--bz-ink-3)]">
                      <th className="py-2 pr-3">栏目名称 / 前缀</th>
                      <th className="py-2 px-3 text-right">PV</th>
                      <th className="py-2 px-3 text-right">UV</th>
                      <th className="py-2 pl-3 text-right">占比</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--bz-border)] text-[13px] tabular-nums">
                    {items.map((item) => (
                      <tr key={item.key}>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-[var(--bz-ink)]">{item.label}</div>
                          <div className="text-[11px] font-mono text-[var(--bz-ink-3)]">{item.key}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold">{formatNumber(item.pv)}</td>
                        <td className="py-2.5 px-3 text-right">{formatNumber(item.uv)}</td>
                        <td className="py-2.5 pl-3 text-right">{item.share}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="暂无目录统计" />
            )}
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader title="自定义目录规则" subtitle="按 URL 前缀将站点内容归类聚合" />
            <form onSubmit={addDirectoryRule} className="space-y-3 mb-5">
              <div className="grid grid-cols-2 gap-2.5">
                <FormField label="栏目名称">
                  <input
                    required
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    placeholder="如：使用文档"
                    className="bz-input text-xs"
                  />
                </FormField>
                <FormField label="URL 前缀">
                  <input
                    required
                    value={rulePrefix}
                    onChange={(e) => setRulePrefix(e.target.value)}
                    placeholder="如：/docs"
                    className="bz-input text-xs font-mono"
                  />
                </FormField>
              </div>
              <button type="submit" className="bz-btn-primary text-xs py-2 w-full">
                <Plus className="w-3.5 h-3.5" />
                添加归类规则
              </button>
            </form>
            <div className="space-y-2">
              {rules.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 border border-[var(--bz-border)] text-xs"
                >
                  <div>
                    <span className="font-semibold text-[var(--bz-ink)]">{r.name}</span>
                    <span className="ml-2 font-mono text-[var(--bz-ink-3)]">{r.prefix}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void deleteDirectoryRule(r.id)}
                    className="bz-btn-ghost p-1 text-[var(--bz-ink-3)] hover:text-[var(--bz-rose)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === 'links' && itemsReady && (
        <Card className={`bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <CardHeader
            title={
              linkMode === 'notFound'
                ? '404 失效页面监测清单'
                : linkMode === 'outbound'
                  ? '出站外链点击排行'
                  : '文件下载统计'
            }
            icon={
              linkMode === 'notFound' ? (
                <AlertTriangle className="w-4 h-4" />
              ) : linkMode === 'outbound' ? (
                <ExternalLink className="w-4 h-4" />
              ) : (
                <Download className="w-4 h-4" />
              )
            }
          />
          {items.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--bz-border)] text-[11px] text-[var(--bz-ink-3)]">
                    <th className="py-2 pr-4">目标 URL / 路径</th>
                    <th className="py-2 px-3 text-right">触发次数</th>
                    <th className="py-2 px-3 text-right">独立访客</th>
                    <th className="py-2 pl-3 text-right">占比</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bz-border)] text-[13px] tabular-nums">
                  {items.map((item) => (
                    <tr key={item.key}>
                      <td className="py-2.5 pr-4 font-mono text-xs text-[var(--bz-ink)] break-all">
                        {item.label}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold">{formatNumber(item.pv)}</td>
                      <td className="py-2.5 px-3 text-right">{formatNumber(item.uv)}</td>
                      <td className="py-2.5 pl-3 text-right">{item.share}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title={
                linkMode === 'notFound'
                  ? '太棒了，当前区间未监测到 404 失效页面'
                  : '当前区间暂无点击记录'
              }
            />
          )}
        </Card>
      )}

      {tab === 'vitals' && vitals && (
        <div className={`space-y-5 bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {vitals.summary.map((v) => {
              const info = vitalDescriptions[v.metric];
              const tone =
                v.rating === 'good'
                  ? 'teal'
                  : v.rating === 'needs-improvement'
                    ? 'amber'
                    : v.rating === 'poor'
                      ? 'rose'
                      : 'neutral';
              return (
                <Card key={v.metric} padding="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--bz-ink)]">{v.metric}</span>
                    <Badge tone={tone}>
                      {v.rating === 'good'
                        ? '优秀'
                        : v.rating === 'needs-improvement'
                          ? '待优化'
                          : v.rating === 'poor'
                            ? '较差'
                            : '无样本'}
                    </Badge>
                  </div>
                  <div className="text-[11px] text-[var(--bz-ink-3)] mt-0.5">{info.label}</div>
                  <div className="text-2xl font-bold tabular-nums mt-3 text-[var(--bz-ink)]">
                    {v.p75 !== null ? `${v.p75}${info.unit ? ` ${info.unit}` : ''}` : '—'}
                  </div>
                  <div className="text-[11px] text-[var(--bz-ink-3)] mt-1 tabular-nums">
                    p75 · 目标 {info.target} · {v.samples} 样本
                  </div>
                  {v.samples > 0 && (
                    <div className="mt-3 flex h-2 rounded-full overflow-hidden bg-[var(--bz-surface-muted)]">
                      <div style={{ width: `${v.goodRate}%`, background: 'var(--bz-teal)' }} />
                      <div style={{ width: `${v.needsImprovementRate}%`, background: 'var(--bz-amber)' }} />
                      <div style={{ width: `${v.poorRate}%`, background: 'var(--bz-rose)' }} />
                    </div>
                  )}
                </Card>
              );
            })}
          </div>

          <Card>
            <CardHeader title="分页面性能体检 (p75)" icon={<Gauge className="w-4 h-4" />} />
            {vitals.byPage.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--bz-border)] text-[11px] text-[var(--bz-ink-3)]">
                      <th className="py-2 pr-4">页面路径</th>
                      <th className="py-2 px-3 text-right">LCP (ms)</th>
                      <th className="py-2 px-3 text-right">INP (ms)</th>
                      <th className="py-2 px-3 text-right">CLS</th>
                      <th className="py-2 px-3 text-right">TTFB (ms)</th>
                      <th className="py-2 px-3 text-right">FCP (ms)</th>
                      <th className="py-2 pl-3 text-right">样本数</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--bz-border)] text-[13px] tabular-nums">
                    {vitals.byPage.map((p) => (
                      <tr key={p.path}>
                        <td className="py-2.5 pr-4 font-mono text-xs text-[var(--bz-ink)]">{p.path}</td>
                        <td className="py-2.5 px-3 text-right">{p.lcp ?? '—'}</td>
                        <td className="py-2.5 px-3 text-right">{p.inp ?? '—'}</td>
                        <td className="py-2.5 px-3 text-right">{p.cls ?? '—'}</td>
                        <td className="py-2.5 px-3 text-right">{p.ttfb ?? '—'}</td>
                        <td className="py-2.5 px-3 text-right">{p.fcp ?? '—'}</td>
                        <td className="py-2.5 pl-3 text-right text-[var(--bz-ink-3)]">{p.samples}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="尚未收到 Web Vitals 样本" description="确保站点设置中已开启性能采集。" />
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
