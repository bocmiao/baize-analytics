import React, { useEffect, useState } from 'react';
import {
  Activity,
  Compass,
  FileText,
  Globe2,
  Pause,
  Play,
  Radio,
  Sparkles,
} from 'lucide-react';
import type { LiveEventItem, RealtimeResponse } from '@shared/types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import { AnimatedNumber, Badge, Card, CardHeader, EmptyState, LoadingSkeleton } from '@/components/ui/Primitives';
import { LivePulseBarChart } from '@/components/charts/EChart';
import { channelLabel, countryLabel, deviceLabel, formatRelativeTime, formatTimeShort } from '@/lib/format';

export function RealtimePage() {
  const { activeSite, refreshTick, lang, setInspectedPath } = useApp();
  const [data, setData] = useState<RealtimeResponse | null>(null);
  const [events, setEvents] = useState<LiveEventItem[]>([]);
  const [flashingIds, setFlashingIds] = useState<Record<string, boolean>>({});
  const [paused, setPaused] = useState(false);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeSite) return;
    let active = true;
    const load = () => {
      apiFetch<RealtimeResponse>(`/api/sites/${activeSite.id}/analytics/realtime`)
        .then((res) => {
          if (!active) return;
          setData(res);
          setEvents(res.recentEvents);
        })
        .catch(() => {})
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    load();
    const timer = setInterval(() => {
      if (!paused && document.visibilityState === 'visible') load();
    }, 15_000);

    let es: EventSource | null = null;
    if (!paused) {
      es = new EventSource(`/api/sites/${activeSite.id}/analytics/realtime/stream`);
      es.onopen = () => setConnected(true);
      es.onerror = () => setConnected(false);
      es.addEventListener('hit', (msg) => {
        try {
          const item = JSON.parse((msg as MessageEvent).data) as LiveEventItem;
          setEvents((prev) => [item, ...prev.filter((e) => e.id !== item.id)].slice(0, 60));
          setFlashingIds((prev) => ({ ...prev, [item.id]: true }));
          setTimeout(() => {
            setFlashingIds((prev) => {
              const next = { ...prev };
              delete next[item.id];
              return next;
            });
          }, 1800);
        } catch {}
      });
    }

    return () => {
      active = false;
      clearInterval(timer);
      es?.close();
      setConnected(false);
    };
  }, [activeSite, paused, refreshTick]);

  if (!activeSite) return null;
  if (loading && !data) {
    return (
      <Card>
        <LoadingSkeleton rows={6} />
      </Card>
    );
  }
  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* Live Hero Banner */}
      <div className="grid lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-4 flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between">
            <Badge tone={paused ? 'neutral' : 'teal'}>
              {!paused && <span className="bz-live-dot mr-0.5" />}
              {paused ? '已暂停推送' : connected ? 'SSE 实时流已连接' : '实时监测中'}
            </Badge>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="bz-btn-secondary px-2.5 py-1 text-xs"
            >
              {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              {paused ? '恢复' : '暂停'}
            </button>
          </div>

          <div className="my-5">
            <div className="text-xs font-medium text-[var(--bz-ink-2)]">近 15 分钟活跃访客</div>
            <div className="text-5xl font-extrabold tracking-tight tabular-nums text-[var(--bz-ink)] mt-1">
              <AnimatedNumber value={data.activeVisitors15m} />
            </div>
            <div className="flex items-center gap-4 mt-4 text-xs text-[var(--bz-ink-2)] tabular-nums">
              <span>
                近 5 分钟：<strong className="text-[var(--bz-ink)]"><AnimatedNumber value={data.activeVisitors5m} /></strong> 人
              </span>
              <span>
                近 30 分钟浏览：<strong className="text-[var(--bz-ink)]"><AnimatedNumber value={data.pageviews30m} /></strong> PV
              </span>
            </div>
          </div>

          <div className="text-[11px] text-[var(--bz-ink-3)] flex items-center gap-1.5">
            <Radio className="w-3.5 h-3.5 text-[var(--bz-teal)]" />
            每当新访客打开站点，事件将毫秒级推送至下方访问流
          </div>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader
            title="近 30 分钟实时脉冲"
            subtitle="按分钟统计页面浏览量变化"
            icon={<Activity className="w-4 h-4" />}
          />
          <LivePulseBarChart
            labels={data.minuteBuckets.map((b) => b.label)}
            values={data.minuteBuckets.map((b) => b.pv)}
            height={190}
          />
        </Card>
      </div>

      {/* Active Pages / Sources / Countries */}
      <div className="grid md:grid-cols-3 gap-5">
        <Card>
          <CardHeader title="正在访问的页面" icon={<FileText className="w-4 h-4" />} />
          {data.activePages.length ? (
            <div className="space-y-2">
              {data.activePages.map((p) => (
                <button
                  key={p.path}
                  type="button"
                  onClick={() => setInspectedPath(p.path)}
                  className="w-full flex items-center justify-between gap-2 text-[13px] py-1.5 px-1.5 -mx-1.5 rounded-lg hover:bg-[var(--bz-surface-muted)] transition-colors text-left"
                >
                  <span className="font-mono text-xs truncate text-[var(--bz-ink)]">{p.path}</span>
                  <span className="tabular-nums font-semibold text-[var(--bz-teal)] shrink-0">
                    {p.visitors} 人
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--bz-ink-3)] py-6 text-center">近 15 分钟暂无活跃页面</p>
          )}
        </Card>

        <Card>
          <CardHeader title="实时流量来源" icon={<Compass className="w-4 h-4" />} />
          {data.activeSources.length ? (
            <div className="space-y-2">
              {data.activeSources.map((s, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 text-[13px] py-1.5 border-b border-[var(--bz-border)] last:border-0"
                >
                  <span className="truncate text-[var(--bz-ink)]">
                    {s.referrer || channelLabel(s.channel, lang)}
                  </span>
                  <span className="tabular-nums font-semibold text-[var(--bz-ink)] shrink-0">
                    {s.visitors} 人
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--bz-ink-3)] py-6 text-center">近 15 分钟暂无来源数据</p>
          )}
        </Card>

        <Card>
          <CardHeader title="活跃访客地域" icon={<Globe2 className="w-4 h-4" />} />
          {data.activeCountries.length ? (
            <div className="space-y-2">
              {data.activeCountries.map((g, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2 text-[13px] py-1.5 border-b border-[var(--bz-border)] last:border-0"
                >
                  <span className="truncate text-[var(--bz-ink)]">
                    {countryLabel(g.country, lang)}
                    {g.region && g.region !== 'Unknown' ? ` · ${g.region}` : ''}
                  </span>
                  <span className="tabular-nums font-semibold text-[var(--bz-ink)] shrink-0">
                    {g.visitors} 人
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--bz-ink-3)] py-6 text-center">近 15 分钟暂无地域数据</p>
          )}
        </Card>
      </div>

      {/* Live Event Stream Feed */}
      <Card>
        <CardHeader
          title="实时访问事件流"
          subtitle={`显示最新 ${events.length} 条访客动态`}
          icon={<Sparkles className="w-4 h-4" />}
        />
        {events.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--bz-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--bz-ink-3)]">
                  <th className="py-2.5 pr-4">时间</th>
                  <th className="py-2.5 pr-4">动作</th>
                  <th className="py-2.5 pr-4">页面路径</th>
                  <th className="py-2.5 pr-4">来源</th>
                  <th className="py-2.5 pr-4">地域</th>
                  <th className="py-2.5">终端</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bz-border)] text-[13px]">
                {events.map((ev) => (
                  <tr
                    key={ev.id}
                    onClick={() => setInspectedPath(ev.path)}
                    className={`cursor-pointer hover:bg-[var(--bz-surface-hover)] transition-colors ${
                      flashingIds[ev.id] ? 'bz-row-flash' : ''
                    }`}
                  >
                    <td className="py-2.5 pr-4 whitespace-nowrap tabular-nums text-xs text-[var(--bz-ink-2)]">
                      <div>{formatTimeShort(ev.ts)}</div>
                      <div className="text-[11px] text-[var(--bz-ink-3)]">
                        {formatRelativeTime(ev.ts, lang)}
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <Badge
                        tone={
                          ev.eventType === 'revenue'
                            ? 'amber'
                            : ev.eventType === 'event'
                              ? 'accent'
                              : 'teal'
                        }
                      >
                        {ev.eventType === 'event'
                          ? ev.eventName || '事件'
                          : ev.eventType === 'revenue'
                            ? '收入'
                            : '浏览'}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-xs text-[var(--bz-ink)] max-w-[260px] truncate">
                      {ev.path}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-[var(--bz-ink-2)] whitespace-nowrap">
                      {ev.referrerHost || channelLabel(ev.channel, lang)}
                    </td>
                    <td className="py-2.5 pr-4 text-xs text-[var(--bz-ink-2)] whitespace-nowrap">
                      {countryLabel(ev.country, lang)}
                      {ev.region && ev.region !== 'Unknown' ? ` · ${ev.region}` : ''}
                    </td>
                    <td className="py-2.5 text-xs text-[var(--bz-ink-3)] whitespace-nowrap">
                      {deviceLabel(ev.device, lang)} · {ev.browser} / {ev.os}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            title="等待新访客到来"
            description="在目标网站嵌入白泽追踪代码后，每次访问与交互都会实时显示在这里。"
          />
        )}
      </Card>
    </div>
  );
}
