import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import type { OverviewResponse } from '@shared/types';
import { apiFetch, ApiError } from '@/lib/api';
import { BreakdownBarList, Card, CardHeader, KpiCard, LoadingSkeleton } from '@/components/ui/Primitives';
import { TrendAreaChart } from '@/components/charts/EChart';
import { channelLabel, formatDuration, formatNumber, formatPercent } from '@/lib/format';

interface SharePayload {
  title: string;
  siteName: string;
  domain: string;
  timezone: string;
  overview: OverviewResponse;
}

export function SharedDashboardPage({ token }: { token: string }) {
  const [data, setData] = useState<SharePayload | null>(null);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadShare = async (pwd?: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch<SharePayload>(`/api/public/shares/${encodeURIComponent(token)}`, {
        method: 'POST',
        body: { password: pwd },
      });
      setData(res);
      setNeedsPassword(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setNeedsPassword(true);
        if (pwd) setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : '无法加载分享报表');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadShare();
  }, [token]);

  return (
    <div className="min-h-screen bg-[var(--bz-bg)] text-[var(--bz-ink)] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <a href="/" className="flex items-center gap-2.5">
            <img src="/brand/baize-head-96.png" alt="白泽" className="w-8 h-8 rounded-lg" />
            <span className="font-bold text-base">白泽统计</span>
          </a>
          {data && (
            <div className="text-right">
              <div className="text-sm font-bold">{data.title}</div>
              <div className="text-xs font-mono text-[var(--bz-ink-3)]">{data.domain}</div>
            </div>
          )}
        </header>

        {loading && <Card><LoadingSkeleton rows={6} /></Card>}

        {!loading && needsPassword && (
          <Card className="max-w-sm mx-auto mt-12">
            <div className="flex flex-col items-center text-center mb-4">
              <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[var(--bz-accent-soft)] text-[var(--bz-accent)] mb-3">
                <Lock className="w-5 h-5" />
              </div>
              <h1 className="text-base font-bold">此公开报表已开启密码保护</h1>
            </div>
            {error && <p className="text-xs text-[var(--bz-rose)] mb-3 text-center">{error}</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void loadShare(password);
              }}
              className="space-y-3"
            >
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="输入访问密码"
                className="bz-input"
              />
              <button type="submit" className="bz-btn-primary w-full">
                解锁查看报表
              </button>
            </form>
          </Card>
        )}

        {!loading && !needsPassword && error && (
          <Card className="max-w-md mx-auto text-center py-10">
            <p className="text-sm text-[var(--bz-rose)]">{error}</p>
          </Card>
        )}

        {!loading && data && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <KpiCard label="浏览量 (PV)" value={formatNumber(data.overview.totals.pv)} delta={data.overview.delta?.pv} />
              <KpiCard label="独立访客 (UV)" value={formatNumber(data.overview.totals.uv)} delta={data.overview.delta?.uv} />
              <KpiCard label="跳出率" value={formatPercent(data.overview.totals.bounceRate)} delta={data.overview.delta?.bounceRate} invertDelta />
              <KpiCard label="平均时长" value={formatDuration(data.overview.totals.avgDuration)} delta={data.overview.delta?.avgDuration} />
            </div>

            <Card>
              <CardHeader title="访问趋势" />
              <TrendAreaChart
                labels={data.overview.series.map((s) => s.label)}
                values={data.overview.series.map((s) => s.pv)}
                seriesName="浏览量"
                height={280}
              />
            </Card>

            <div className="grid md:grid-cols-2 gap-5">
              <Card>
                <CardHeader title="热门页面" />
                <BreakdownBarList
                  items={data.overview.topPages.map((p) => ({
                    key: p.key,
                    label: p.key,
                    value: p.pv,
                    share: p.share,
                  }))}
                />
              </Card>
              <Card>
                <CardHeader title="流量来源" />
                <BreakdownBarList
                  items={data.overview.topSources.map((s) => ({
                    key: s.key,
                    label: channelLabel(s.key),
                    value: s.pv,
                    share: s.share,
                  }))}
                  barColor="var(--bz-teal)"
                />
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
