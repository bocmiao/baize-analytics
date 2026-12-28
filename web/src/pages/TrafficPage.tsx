import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ListFilter,
  ShieldAlert,
} from 'lucide-react';
import type {
  BotStatsResponse,
  Granularity,
  OverviewResponse,
  VisitSessionItem,
} from '@shared/types';
import { apiFetch, buildQuery } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  LoadingSkeleton,
  SegmentedTabs,
} from '@/components/ui/Primitives';
import { BrowserIcon, CountryFlag, ReferrerIcon } from '@/components/ui/BrandIcons';
import { TrendAreaChart } from '@/components/charts/EChart';
import {
  channelLabel,
  countryLabel,
  deviceLabel,
  formatDuration,
  formatNumber,
  formatPercent,
  formatTimeShort,
} from '@/lib/format';

export function TrafficPage() {
  const { activeSite, from, to, compare, filters, refreshTick, lang, notify } = useApp();
  const [subTab, setSubTab] = useState<'trends' | 'visits' | 'bots'>('trends');
  const [robotsPolicy, setRobotsPolicy] = useState<'allow_ai_search' | 'block_ai_train'>('block_ai_train');
  const [robotsCopied, setRobotsCopied] = useState(false);
  const [granularity, setGranularity] = useState<Granularity>('day');
  const [metric, setMetric] = useState<'pv' | 'uv' | 'uniqueIps' | 'sessions'>('pv');

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [visits, setVisits] = useState<{ total: number; page: number; items: VisitSessionItem[] } | null>(null);
  const [visitsPage, setVisitsPage] = useState(1);
  const [expandedSession, setExpandedSession] = useState<string | null>(null);
  const [bots, setBots] = useState<BotStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeSite) return;
    setLoading(true);
    const qs = buildQuery({ from, to, compare, granularity, ...filters });
    if (subTab === 'trends') {
      apiFetch<OverviewResponse>(`/api/sites/${activeSite.id}/analytics/overview${qs}`)
        .then(setOverview)
        .finally(() => setLoading(false));
    } else if (subTab === 'visits') {
      const vqs = buildQuery({ from, to, page: visitsPage, pageSize: 25, ...filters });
      apiFetch<{ total: number; page: number; items: VisitSessionItem[] }>(
        `/api/sites/${activeSite.id}/analytics/visits${vqs}`,
      )
        .then(setVisits)
        .finally(() => setLoading(false));
    } else {
      const bqs = buildQuery({ from, to });
      apiFetch<BotStatsResponse>(`/api/sites/${activeSite.id}/analytics/bots${bqs}`)
        .then(setBots)
        .finally(() => setLoading(false));
    }
  }, [activeSite, subTab, from, to, compare, granularity, filters, visitsPage, refreshTick]);

  if (!activeSite) return null;

  function exportSeriesCsv() {
    if (!overview) return;
    const header = '时间,浏览量(PV),独立访客(UV),独立IP,会话数,新访客,跳出率,平均时长(秒)';
    const lines = overview.series.map((s) =>
      [s.bucket, s.pv, s.uv, s.uniqueIps, s.sessions, s.newVisitors, `${(s.bounceRate * 100).toFixed(1)}%`, s.avgDuration].join(','),
    );
    const blob = new Blob(['\uFEFF' + [header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `baize-traffic-${activeSite!.domain}-${from}.csv`;
    a.click();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={subTab}
          onChange={(v) => {
            setSubTab(v);
            setVisitsPage(1);
          }}
          options={[
            { value: 'trends', label: '流量趋势与明细表' },
            { value: 'visits', label: '访问会话日志' },
            { value: 'bots', label: 'AI 与搜索引擎爬虫' },
          ]}
        />

        {subTab === 'trends' && (
          <div className="flex items-center gap-2">
            <SegmentedTabs
              size="sm"
              value={granularity}
              onChange={setGranularity}
              options={[
                { value: 'hour', label: '按时' },
                { value: 'day', label: '按日' },
                { value: 'week', label: '按周' },
                { value: 'month', label: '按月' },
              ]}
            />
            <button type="button" onClick={exportSeriesCsv} className="bz-btn-secondary text-xs py-1.5">
              <Download className="w-3.5 h-3.5" />
              导出 CSV
            </button>
          </div>
        )}
      </div>

      {loading &&
        ((subTab === 'trends' && !overview) ||
          (subTab === 'visits' && !visits) ||
          (subTab === 'bots' && !bots)) && (
          <Card>
            <LoadingSkeleton rows={6} />
          </Card>
        )}

      {subTab === 'trends' && overview && (
        <div className={`space-y-6 bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <Card>
            <CardHeader
              title="周期流量趋势"
              icon={<BarChart3 className="w-4 h-4" />}
              action={
                <SegmentedTabs
                  size="sm"
                  value={metric}
                  onChange={setMetric}
                  options={[
                    { value: 'pv', label: '浏览量' },
                    { value: 'uv', label: '访客数' },
                    { value: 'uniqueIps', label: '独立 IP' },
                    { value: 'sessions', label: '会话数' },
                  ]}
                />
              }
            />
            <TrendAreaChart
              labels={overview.series.map((p) => p.label)}
              values={overview.series.map((p) => p[metric])}
              previousValues={
                compare && overview.previousSeries
                  ? overview.previousSeries.map((p) => p[metric])
                  : null
              }
              seriesName={
                metric === 'pv' ? '浏览量' : metric === 'uv' ? '访客数' : metric === 'uniqueIps' ? '独立 IP' : '会话数'
              }
              height={290}
            />
          </Card>

          <Card>
            <CardHeader title="分时段明细数据" subtitle={`共 ${overview.series.length} 条记录`} />
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--bz-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--bz-ink-3)]">
                    <th className="py-2.5 pr-4">时段</th>
                    <th className="py-2.5 px-3 text-right">浏览量 (PV)</th>
                    <th className="py-2.5 px-3 text-right">独立访客 (UV)</th>
                    <th className="py-2.5 px-3 text-right">独立 IP</th>
                    <th className="py-2.5 px-3 text-right">新访客</th>
                    <th className="py-2.5 px-3 text-right">会话数</th>
                    <th className="py-2.5 px-3 text-right">跳出率</th>
                    <th className="py-2.5 pl-3 text-right">平均时长</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--bz-border)] text-[13px] tabular-nums">
                  {overview.series
                    .slice()
                    .reverse()
                    .map((row) => (
                      <tr key={row.bucket} className="hover:bg-[var(--bz-surface-hover)]">
                        <td className="py-2.5 pr-4 font-medium text-[var(--bz-ink)]">{row.bucket}</td>
                        <td className="py-2.5 px-3 text-right font-semibold">{formatNumber(row.pv)}</td>
                        <td className="py-2.5 px-3 text-right">{formatNumber(row.uv)}</td>
                        <td className="py-2.5 px-3 text-right">{formatNumber(row.uniqueIps)}</td>
                        <td className="py-2.5 px-3 text-right">{formatNumber(row.newVisitors)}</td>
                        <td className="py-2.5 px-3 text-right">{formatNumber(row.sessions)}</td>
                        <td className="py-2.5 px-3 text-right">{formatPercent(row.bounceRate)}</td>
                        <td className="py-2.5 pl-3 text-right">{formatDuration(row.avgDuration, lang)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {subTab === 'visits' && visits && (
        <Card className={`bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <CardHeader
            title="访客会话明细"
            subtitle={`共 ${visits.total} 次独立会话，点击任意行展开完整访问轨迹`}
            icon={<ListFilter className="w-4 h-4" />}
          />
          {visits.items.length ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--bz-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--bz-ink-3)]">
                      <th className="py-2.5 pr-3 w-8" />
                      <th className="py-2.5 pr-4">时间</th>
                      <th className="py-2.5 pr-4">入口页 → 退出页</th>
                      <th className="py-2.5 pr-4">来源渠道</th>
                      <th className="py-2.5 pr-4">地域 / 网段</th>
                      <th className="py-2.5 pr-4">设备环境</th>
                      <th className="py-2.5 text-right">页数 / 时长</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--bz-border)] text-[13px]">
                    {visits.items.map((s) => {
                      const expanded = expandedSession === s.sessionId;
                      return (
                        <React.Fragment key={s.sessionId}>
                          <tr
                            onClick={() => setExpandedSession(expanded ? null : s.sessionId)}
                            className="cursor-pointer hover:bg-[var(--bz-surface-hover)] transition-colors"
                          >
                            <td className="py-3 pr-2 text-[var(--bz-ink-3)]">
                              {expanded ? (
                                <ChevronDown className="w-4 h-4" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </td>
                            <td className="py-3 pr-4 whitespace-nowrap tabular-nums">
                              <div className="font-medium text-xs text-[var(--bz-ink)]">
                                {new Date(s.startedAt).toLocaleDateString('zh-CN')} {formatTimeShort(s.startedAt)}
                              </div>
                              <Badge tone={s.isNewVisitor ? 'accent' : 'neutral'} className="mt-1">
                                {s.isNewVisitor ? '新访客' : '回访'}
                              </Badge>
                            </td>
                            <td className="py-3 pr-4 font-mono text-xs max-w-[260px]">
                              <div className="truncate text-[var(--bz-ink)]">{s.entryPath}</div>
                              {s.exitPath !== s.entryPath && (
                                <div className="truncate text-[var(--bz-ink-3)]">→ {s.exitPath}</div>
                              )}
                            </td>
                            <td className="py-3 pr-4 text-xs">
                              <div className="font-medium text-[var(--bz-ink)] inline-flex items-center gap-1.5">
                                <ReferrerIcon host={s.referrerHost} channel={s.channel} size={14} />
                                <span>{s.referrerHost || channelLabel(s.channel, lang)}</span>
                              </div>
                              {s.utmCampaign && (
                                <div className="text-[11px] text-[var(--bz-accent)]">
                                  utm: {s.utmCampaign}
                                </div>
                              )}
                            </td>
                            <td className="py-3 pr-4 text-xs text-[var(--bz-ink-2)] whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <CountryFlag code={s.country} size={15} />
                                <span>
                                  {countryLabel(s.country, lang)}
                                  {s.region !== 'Unknown' ? ` · ${s.region}` : ''}
                                </span>
                              </div>
                              <div className="text-[11px] font-mono text-[var(--bz-ink-3)]">
                                {s.maskedIp}
                              </div>
                            </td>
                            <td className="py-3 pr-4 text-xs text-[var(--bz-ink-2)] whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5">
                                <BrowserIcon name={s.browser} size={14} />
                                <span>{deviceLabel(s.device, lang)} · {s.browser} / {s.os}</span>
                              </span>
                            </td>
                            <td className="py-3 text-right tabular-nums whitespace-nowrap">
                              <div className="font-semibold text-[var(--bz-ink)]">{s.pageviews} 页</div>
                              <div className="text-xs text-[var(--bz-ink-3)]">
                                {formatDuration(s.durationSeconds, lang)}
                              </div>
                            </td>
                          </tr>
                          {expanded && (
                            <tr style={{ background: 'var(--bz-surface-hover)' }}>
                              <td colSpan={7} className="px-6 py-4">
                                <div className="text-xs font-semibold text-[var(--bz-ink-2)] mb-2.5">
                                  完整会话行为轨迹（访客标识 #{s.visitorHash} · 分辨率 {s.screen || '—'}）
                                </div>
                                <ol className="space-y-2 border-l-2 border-[var(--bz-accent)]/40 pl-4">
                                  {s.trail.map((step, i) => (
                                    <li key={i} className="flex items-center gap-3 text-xs">
                                      <span className="tabular-nums text-[var(--bz-ink-3)] w-16 shrink-0">
                                        {formatTimeShort(step.ts)}
                                      </span>
                                      <Badge tone={step.type === 'event' ? 'accent' : 'teal'}>
                                        {step.type === 'event' ? step.eventName || '事件' : '页面浏览'}
                                      </Badge>
                                      <span className="font-mono text-[var(--bz-ink)]">{step.path}</span>
                                    </li>
                                  ))}
                                </ol>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {visits.total > 25 && (
                <div className="flex items-center justify-between pt-4 mt-4 border-t border-[var(--bz-border)] text-xs">
                  <span className="text-[var(--bz-ink-3)]">
                    第 {visitsPage} 页 · 共 {Math.ceil(visits.total / 25)} 页
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={visitsPage <= 1}
                      onClick={() => setVisitsPage((p) => p - 1)}
                      className="bz-btn-secondary py-1 px-3 text-xs"
                    >
                      上一页
                    </button>
                    <button
                      type="button"
                      disabled={visitsPage * 25 >= visits.total}
                      onClick={() => setVisitsPage((p) => p + 1)}
                      className="bz-btn-secondary py-1 px-3 text-xs"
                    >
                      下一页
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <EmptyState title="该范围暂无会话日志" description="调整时间区间或清除筛选条件后重试。" />
          )}
        </Card>
      )}

      {subTab === 'bots' && bots && (
        <div className={`space-y-5 bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card padding="p-4">
              <div className="text-xs text-[var(--bz-ink-3)]">已过滤爬虫总计</div>
              <div className="text-2xl font-bold tabular-nums mt-1">{formatNumber(bots.totalHits)}</div>
            </Card>
            <Card padding="p-4">
              <div className="text-xs text-[var(--bz-ink-3)]">AI 模型爬虫 (GPTBot/Claude等)</div>
              <div className="text-2xl font-bold tabular-nums mt-1 text-[var(--bz-accent)]">
                {formatNumber(bots.aiCrawlerHits)}
              </div>
            </Card>
            <Card padding="p-4">
              <div className="text-xs text-[var(--bz-ink-3)]">搜索引擎蜘蛛</div>
              <div className="text-2xl font-bold tabular-nums mt-1 text-[var(--bz-teal)]">
                {formatNumber(bots.searchCrawlerHits)}
              </div>
            </Card>
            <Card padding="p-4">
              <div className="text-xs text-[var(--bz-ink-3)]">监控与自动化脚本</div>
              <div className="text-2xl font-bold tabular-nums mt-1 text-[var(--bz-ink-2)]">
                {formatNumber(bots.otherBotHits)}
              </div>
            </Card>
          </div>

          <div className="grid lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-5">
              <CardHeader title="爬虫来源分布" icon={<Bot className="w-4 h-4" />} />
              {bots.byBot.length ? (
                <div className="space-y-2.5">
                  {bots.byBot.map((b) => (
                    <div key={`${b.botName}-${b.category}`} className="flex items-center justify-between text-xs py-1.5 border-b border-[var(--bz-border)] last:border-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge tone={b.category === 'ai' ? 'accent' : b.category === 'search' ? 'teal' : 'neutral'}>
                          {b.category === 'ai' ? 'AI' : b.category === 'search' ? '搜索' : '其他'}
                        </Badge>
                        <span className="font-medium text-[var(--bz-ink)] truncate">{b.botName}</span>
                      </div>
                      <span className="tabular-nums font-semibold shrink-0">
                        {formatNumber(b.hits)} ({b.share}%)
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState title="暂无爬虫记录" />
              )}
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader title="近期爬虫抓取记录" subtitle="自动排除在真实访客指标之外" />
              {bots.recentHits.length ? (
                <div className="overflow-x-auto max-h-[380px]">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--bz-border)] text-[11px] text-[var(--bz-ink-3)]">
                        <th className="py-2 pr-3">时间</th>
                        <th className="py-2 pr-3">爬虫</th>
                        <th className="py-2 pr-3">抓取路径</th>
                        <th className="py-2">来源网段</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--bz-border)] text-xs">
                      {bots.recentHits.map((h) => (
                        <tr key={h.id}>
                          <td className="py-2 pr-3 tabular-nums text-[var(--bz-ink-3)] whitespace-nowrap">
                            {new Date(h.ts).toLocaleDateString('zh-CN')} {formatTimeShort(h.ts)}
                          </td>
                          <td className="py-2 pr-3 font-medium text-[var(--bz-ink)] whitespace-nowrap">
                            {h.botName}
                          </td>
                          <td className="py-2 pr-3 font-mono text-[var(--bz-ink-2)] truncate max-w-[200px]">
                            {h.path}
                          </td>
                          <td className="py-2 font-mono text-[var(--bz-ink-3)]">{h.maskedIp}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="暂无抓取日志" />
              )}
            </Card>
          </div>

          {/* robots.txt AI Crawler Policy Generator */}
          <Card className="space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-[var(--bz-ink-3)] mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-sm font-semibold text-[var(--bz-ink)]">
                    robots.txt AI 爬虫管控规则生成器
                  </h3>
                  <p className="text-xs text-[var(--bz-ink-2)]">
                    根据上方观测到的爬虫抓取情况，一键生成标准 robots.txt 策略管理大模型训练与 AI 搜索引用。
                  </p>
                </div>
              </div>
              <SegmentedTabs
                size="sm"
                value={robotsPolicy}
                onChange={setRobotsPolicy}
                options={[
                  { value: 'block_ai_train', label: '保留搜索引流 · 屏蔽 AI 语料训练' },
                  { value: 'allow_ai_search', label: '全面开放搜索与 AI 助手引用' },
                ]}
              />
            </div>

            {(() => {
              const snippet =
                robotsPolicy === 'block_ai_train'
                  ? `# 允许 Google / 百度 / Bing 及 ChatGPT 搜索引用，禁止无偿语料训练抓取\nUser-agent: Googlebot\nUser-agent: Baiduspider\nUser-agent: bingbot\nUser-agent: OAI-SearchBot\nUser-agent: PerplexityBot\nAllow: /\n\nUser-agent: GPTBot\nUser-agent: ClaudeBot\nUser-agent: Google-Extended\nUser-agent: Bytespider\nUser-agent: CCBot\nDisallow: /\n\nSitemap: https://${activeSite.domain}/sitemap.xml`
                  : `# 允许主流搜索引擎与 AI 问答助手索引站点公开内容\nUser-agent: *\nAllow: /\n\nSitemap: https://${activeSite.domain}/sitemap.xml`;
              return (
                <div className="relative">
                  <pre className="rounded-xl bg-slate-950 text-sky-300 p-4 font-mono text-xs leading-relaxed overflow-x-auto">
                    {snippet}
                  </pre>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(snippet);
                      setRobotsCopied(true);
                      notify('robots.txt 规则已复制', 'success');
                      setTimeout(() => setRobotsCopied(false), 1800);
                    }}
                    className="bz-btn-secondary py-1 px-2.5 text-xs absolute top-3 right-3"
                  >
                    {robotsCopied ? <Check className="w-3.5 h-3.5 text-[var(--bz-teal)]" /> : <Copy className="w-3.5 h-3.5" />}
                    {robotsCopied ? '已复制' : '复制规则'}
                  </button>
                </div>
              );
            })()}
          </Card>
        </div>
      )}
    </div>
  );
}
