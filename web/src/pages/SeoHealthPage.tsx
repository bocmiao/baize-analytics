import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Play,
  RefreshCw,
  SearchCheck,
} from 'lucide-react';
import type { SeoScanRecord } from '@shared/types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import { AnimatedNumber, Badge, Card, CardHeader, EmptyState, LoadingSkeleton, SegmentedTabs, Select } from '@/components/ui/Primitives';

function ScoreRing({ score }: { score: number }) {
  const radius = 46;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.max(0, Math.min(100, score)) / 100) * circumference;
  const color = score >= 85 ? 'var(--bz-teal)' : score >= 65 ? 'var(--bz-amber)' : 'var(--bz-rose)';
  const label = score >= 85 ? '健康优秀' : score >= 65 ? '存在优化空间' : '需尽快修复';

  return (
    <div className="flex items-center gap-5">
      <div className="relative w-28 h-28 shrink-0">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 110 110">
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke="var(--bz-surface-muted)"
            strokeWidth="9"
          />
          <circle
            cx="55"
            cy="55"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-extrabold tabular-nums text-[var(--bz-ink)]">
            <AnimatedNumber value={score} />
          </span>
          <span className="text-[10px] font-semibold text-[var(--bz-ink-3)]">/ 100</span>
        </div>
      </div>
      <div>
        <div className="text-sm font-bold text-[var(--bz-ink)]">{label}</div>
        <p className="text-xs text-[var(--bz-ink-2)] mt-1 max-w-xs leading-relaxed">
          综合评估页面标题、Meta 摘要、H1 层级、Canonical、移动端适配、图片 Alt、响应耗时与站点地图。
        </p>
      </div>
    </div>
  );
}

export function SeoHealthPage() {
  const { activeSite, refreshTick, notify } = useApp();
  const [scans, setScans] = useState<SeoScanRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [targetUrl, setTargetUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'warning' | 'pass'>('all');

  useEffect(() => {
    if (!activeSite) return;
    setTargetUrl(`https://${activeSite.domain}`);
    setLoading(true);
    apiFetch<{ scans: SeoScanRecord[] }>(`/api/sites/${activeSite.id}/seo/scans`)
      .then((res) => {
        setScans(res.scans);
        if (res.scans[0]) setSelectedId(res.scans[0].id);
      })
      .finally(() => setLoading(false));
  }, [activeSite, refreshTick]);

  if (!activeSite) return null;

  async function runScan(e: React.FormEvent) {
    e.preventDefault();
    if (scanning) return;
    setScanning(true);
    try {
      const res = await apiFetch<{ scan: SeoScanRecord }>(`/api/sites/${activeSite!.id}/seo/scan`, {
        method: 'POST',
        body: { url: targetUrl.trim() || `https://${activeSite!.domain}`, maxPages: 6 },
      });
      setScans((prev) => [res.scan, ...prev]);
      setSelectedId(res.scan.id);
      notify(`SEO 体检完成，综合得分 ${res.scan.score} 分`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '扫描失败，请确认目标网址可公开访问', 'error');
    } finally {
      setScanning(false);
    }
  }

  const currentIdx = Math.max(0, scans.findIndex((s) => s.id === selectedId));
  const current = scans[currentIdx] ?? null;
  const previousScan = scans[currentIdx + 1] ?? null;
  const scoreDelta = current && previousScan ? current.score - previousScan.score : null;
  const visibleIssues =
    current?.issues.filter((i) => severityFilter === 'all' || i.severity === severityFilter) ?? [];

  return (
    <div className="space-y-6">
      {/* Scanner Trigger Bar */}
      <Card>
        <form onSubmit={runScan} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex-1 relative">
            <SearchCheck className="w-4 h-4 text-[var(--bz-ink-3)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              required
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              placeholder={`https://${activeSite.domain}`}
              className="bz-input pl-10 font-mono text-xs"
            />
          </div>
          <button type="submit" disabled={scanning} className="bz-btn-primary text-xs py-2.5 px-5 shrink-0">
            {scanning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {scanning ? '正在实时抓取体检…' : '立即执行 SEO 体检'}
          </button>
        </form>
      </Card>

      {loading && <Card><LoadingSkeleton rows={5} /></Card>}

      {!loading && !current && (
        <Card>
          <EmptyState
            title="尚未执行过 SEO 健康体检"
            description="点击上方「立即执行 SEO 体检」，白泽将自动抓取站点核心页面并生成可操作的诊断清单。"
            icon={<SearchCheck className="w-6 h-6" />}
          />
        </Card>
      )}

      {!loading && current && (
        <>
          {/* Score & Summary */}
          <div className="grid lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-6 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                {scoreDelta !== null ? (
                  <Badge tone={scoreDelta >= 0 ? 'teal' : 'rose'}>
                    较上次扫描 {scoreDelta >= 0 ? `+${scoreDelta}` : scoreDelta} 分
                  </Badge>
                ) : (
                  <Badge tone="neutral">首次体检基线</Badge>
                )}
                {scans.length > 1 && (
                  <Select
                    size="sm"
                    align="right"
                    value={current.id}
                    onChange={(v) => setSelectedId(v)}
                    className="w-56"
                    ariaLabel="切换历史扫描记录"
                    options={scans.map((s) => ({
                      value: s.id,
                      label: `${new Date(s.createdAt).toLocaleString('zh-CN')} · ${s.score} 分`,
                    }))}
                  />
                )}
              </div>
              <ScoreRing score={current.score} />
            </Card>
            <Card className="lg:col-span-6 flex flex-col justify-between gap-4">
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl p-3" style={{ background: 'var(--bz-rose-soft)' }}>
                  <div className="text-2xl font-bold tabular-nums text-[var(--bz-rose)]">
                    {current.criticalCount}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--bz-rose)] mt-0.5">严重问题</div>
                </div>
                <div className="rounded-xl p-3" style={{ background: 'var(--bz-amber-soft)' }}>
                  <div className="text-2xl font-bold tabular-nums text-[var(--bz-amber)]">
                    {current.warningCount}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--bz-amber)] mt-0.5">优化建议</div>
                </div>
                <div className="rounded-xl p-3" style={{ background: 'var(--bz-teal-soft)' }}>
                  <div className="text-2xl font-bold tabular-nums text-[var(--bz-teal)]">
                    {current.passedCount}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--bz-teal)] mt-0.5">已通过项</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--bz-ink-2)]">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge tone={current.hasRobotsTxt ? 'teal' : 'amber'}>
                    robots.txt {current.hasRobotsTxt ? '已配置' : '缺失'}
                  </Badge>
                  <Badge tone={current.hasSitemapXml ? 'teal' : 'amber'}>
                    sitemap.xml {current.hasSitemapXml ? '已发现' : '缺失'}
                  </Badge>
                  <Badge tone="neutral">共抓取 {current.pagesScanned} 页</Badge>
                </div>
                <span className="text-[11px] text-[var(--bz-ink-3)]">
                  扫描时间：{new Date(current.createdAt).toLocaleString('zh-CN')}
                </span>
              </div>
            </Card>
          </div>

          {/* Issues Checklist */}
          <Card>
            <CardHeader
              title="诊断问题与修复建议"
              subtitle={`当前扫描目标：${current.targetUrl}`}
              action={
                <SegmentedTabs
                  size="sm"
                  value={severityFilter}
                  onChange={setSeverityFilter}
                  options={[
                    { value: 'all', label: `全部 (${current.issues.length})` },
                    { value: 'critical', label: `严重 (${current.criticalCount})` },
                    { value: 'warning', label: `警告 (${current.warningCount})` },
                    { value: 'pass', label: `通过 (${current.passedCount})` },
                  ]}
                />
              }
            />
            <div className="space-y-2.5">
              {visibleIssues.map((issue, i) => (
                <div
                  key={`${issue.code}-${i}`}
                  className="rounded-xl border border-[var(--bz-border)] p-3.5 flex items-start gap-3"
                >
                  {issue.severity === 'critical' ? (
                    <AlertCircle className="w-5 h-5 text-[var(--bz-rose)] shrink-0 mt-0.5" />
                  ) : issue.severity === 'warning' ? (
                    <AlertTriangle className="w-5 h-5 text-[var(--bz-amber)] shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-[var(--bz-teal)] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[var(--bz-ink)]">{issue.title}</div>
                    <p className="text-xs text-[var(--bz-ink-2)] mt-0.5 leading-relaxed">
                      {issue.description}
                    </p>
                    <a
                      href={issue.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--bz-ink-3)] hover:text-[var(--bz-accent)] mt-1"
                    >
                      {issue.url}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Audited Pages Table */}
          {current.pages.length > 0 && (
            <Card>
              <CardHeader title="单页抓取体检明细" />
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--bz-border)] text-[11px] text-[var(--bz-ink-3)]">
                      <th className="py-2 pr-3">页面路径</th>
                      <th className="py-2 px-2 text-center">状态</th>
                      <th className="py-2 px-2 text-right">耗时</th>
                      <th className="py-2 px-2">Title 标题</th>
                      <th className="py-2 px-2 text-center">Meta 摘要</th>
                      <th className="py-2 px-2 text-center">H1</th>
                      <th className="py-2 px-2 text-center">缺 Alt 图</th>
                      <th className="py-2 pl-2 text-right">评分</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--bz-border)] text-xs tabular-nums">
                    {current.pages.map((p) => (
                      <tr key={p.url}>
                        <td className="py-2.5 pr-3 font-mono font-medium text-[var(--bz-ink)]">
                          {p.path}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <Badge tone={p.statusCode < 300 ? 'teal' : 'rose'}>{p.statusCode}</Badge>
                        </td>
                        <td className="py-2.5 px-2 text-right">{p.loadMs} ms</td>
                        <td className="py-2.5 px-2 max-w-[240px] truncate text-[var(--bz-ink-2)]" title={p.title}>
                          {p.title || <span className="text-[var(--bz-rose)]">缺失</span>}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          {p.metaDescriptionLength > 0 ? (
                            <span className="text-[var(--bz-teal)]">{p.metaDescriptionLength} 字</span>
                          ) : (
                            <span className="text-[var(--bz-amber)]">缺失</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-center">{p.h1Count}</td>
                        <td className="py-2.5 px-2 text-center">
                          {p.imagesMissingAlt > 0 ? (
                            <span className="text-[var(--bz-amber)] font-semibold">{p.imagesMissingAlt}</span>
                          ) : (
                            '0'
                          )}
                        </td>
                        <td className="py-2.5 pl-2 text-right font-bold">{p.score}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
