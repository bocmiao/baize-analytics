import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Filter,
  GitBranch,
  Grid3X3,
  Plus,
  Target,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  FunnelResult,
  GoalMetricItem,
  JourneyTransition,
  RetentionCohortRow,
} from '@shared/types';
import { apiFetch, buildQuery } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  LoadingSkeleton,
  Modal,
  SegmentedTabs,
  Select,
} from '@/components/ui/Primitives';
import { channelLabel, formatNumber } from '@/lib/format';
import { TrendAreaChart } from '@/components/charts/EChart';

interface EventItem {
  name: string;
  count: number;
  visitors: number;
  share: number;
  trend?: Array<{ day: string; count: number }>;
  properties: Array<{ key: string; topValues: Array<{ value: string; count: number }> }>;
}

export function BehaviorPage() {
  const { activeSite, from, to, refreshTick, notify, setInspectedPath } = useApp();
  const [tab, setTab] = useState<'funnels' | 'goals' | 'events' | 'retention' | 'journeys'>('funnels');
  const [loading, setLoading] = useState(true);

  const [funnels, setFunnels] = useState<FunnelResult[]>([]);
  const [goals, setGoals] = useState<GoalMetricItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<string>('');
  const [cohorts, setCohorts] = useState<RetentionCohortRow[]>([]);
  const [journeys, setJourneys] = useState<JourneyTransition[]>([]);
  const [loadedTabs, setLoadedTabs] = useState<Record<string, boolean>>({});

  const [goalModal, setGoalModal] = useState(false);
  const [goalForm, setGoalForm] = useState({ name: '', type: 'event' as 'event' | 'pageview', matchValue: '' });

  const [funnelModal, setFunnelModal] = useState(false);
  const [funnelName, setFunnelName] = useState('');
  const [funnelSteps, setFunnelSteps] = useState<Array<{ label: string; type: 'pageview' | 'event'; matchValue: string }>>([
    { label: '进入首页', type: 'pageview', matchValue: '/' },
    { label: '阅读文档', type: 'pageview', matchValue: '/docs/quickstart' },
  ]);

  const reload = () => {
    if (!activeSite) return;
    setLoading(true);
    const qs = buildQuery({ from, to });
    if (tab === 'funnels') {
      apiFetch<{ results: FunnelResult[] }>(`/api/sites/${activeSite.id}/funnels${qs}`)
        .then((r) => {
          setFunnels(r.results);
          setLoadedTabs((p) => ({ ...p, funnels: true }));
        })
        .finally(() => setLoading(false));
    } else if (tab === 'goals') {
      apiFetch<{ metrics: GoalMetricItem[] }>(`/api/sites/${activeSite.id}/goals${qs}`)
        .then((r) => {
          setGoals(r.metrics);
          setLoadedTabs((p) => ({ ...p, goals: true }));
        })
        .finally(() => setLoading(false));
    } else if (tab === 'events') {
      apiFetch<{ events: EventItem[] }>(`/api/sites/${activeSite.id}/events${qs}`)
        .then((r) => {
          setEvents(r.events);
          if (r.events[0] && !selectedEvent) setSelectedEvent(r.events[0].name);
          setLoadedTabs((p) => ({ ...p, events: true }));
        })
        .finally(() => setLoading(false));
    } else if (tab === 'retention') {
      apiFetch<{ cohorts: RetentionCohortRow[] }>(`/api/sites/${activeSite.id}/retention${qs}`)
        .then((r) => {
          setCohorts(r.cohorts);
          setLoadedTabs((p) => ({ ...p, retention: true }));
        })
        .finally(() => setLoading(false));
    } else {
      apiFetch<{ transitions: JourneyTransition[] }>(`/api/sites/${activeSite.id}/journeys${qs}`)
        .then((r) => {
          setJourneys(r.transitions);
          setLoadedTabs((p) => ({ ...p, journeys: true }));
        })
        .finally(() => setLoading(false));
    }
  };

  useEffect(() => {
    reload();
  }, [activeSite, tab, from, to, refreshTick]);

  if (!activeSite) return null;

  async function createGoal(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/api/sites/${activeSite!.id}/goals`, { method: 'POST', body: goalForm });
      notify('转化目标已创建', 'success');
      setGoalModal(false);
      setGoalForm({ name: '', type: 'event', matchValue: '' });
      reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : '创建失败', 'error');
    }
  }

  async function deleteGoal(id: string) {
    await apiFetch(`/api/sites/${activeSite!.id}/goals/${id}`, { method: 'DELETE' });
    notify('目标已删除', 'info');
    reload();
  }

  async function createFunnel(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/api/sites/${activeSite!.id}/funnels`, {
        method: 'POST',
        body: { name: funnelName, steps: funnelSteps },
      });
      notify('转化漏斗已创建', 'success');
      setFunnelModal(false);
      setFunnelName('');
      reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : '创建失败', 'error');
    }
  }

  async function deleteFunnel(id: string) {
    await apiFetch(`/api/sites/${activeSite!.id}/funnels/${id}`, { method: 'DELETE' });
    notify('漏斗已删除', 'info');
    reload();
  }

  const activeEvent = events.find((e) => e.name === selectedEvent) ?? events[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'funnels', label: '转化漏斗' },
            { value: 'goals', label: '转化目标' },
            { value: 'events', label: '自定义事件' },
            { value: 'retention', label: '留存热力图' },
            { value: 'journeys', label: '页面流转路径' },
          ]}
        />

        {tab === 'goals' && (
          <button type="button" onClick={() => setGoalModal(true)} className="bz-btn-primary text-xs py-2">
            <Plus className="w-4 h-4" />
            新建目标
          </button>
        )}
        {tab === 'funnels' && (
          <button type="button" onClick={() => setFunnelModal(true)} className="bz-btn-primary text-xs py-2">
            <Plus className="w-4 h-4" />
            新建漏斗
          </button>
        )}
      </div>

      {loading && !loadedTabs[tab] && <Card><LoadingSkeleton rows={6} /></Card>}

      {/* Funnels */}
      {loadedTabs.funnels && tab === 'funnels' && (
        <div className={`space-y-5 bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          {funnels.length ? (
            funnels.map((funnel) => (
              <Card key={funnel.id}>
                <CardHeader
                  title={funnel.name}
                  subtitle={`全程转化率 ${funnel.overallConversionRate}%`}
                  icon={<Filter className="w-4 h-4" />}
                  action={
                    <div className="flex items-center gap-2">
                      <Badge tone="teal">总转化 {funnel.overallConversionRate}%</Badge>
                      <button
                        type="button"
                        onClick={() => void deleteFunnel(funnel.id)}
                        className="bz-btn-ghost p-1.5 text-[var(--bz-ink-3)] hover:text-[var(--bz-rose)]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  }
                />

                <div className="space-y-3.5 mt-2">
                  {funnel.steps.map((step, idx) => (
                    <div key={idx} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] shrink-0"
                            style={{ background: 'var(--bz-accent-soft)', color: 'var(--bz-accent)' }}
                          >
                            {idx + 1}
                          </span>
                          <span className="font-semibold text-[var(--bz-ink)] truncate">
                            {step.label}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--bz-ink-3)] hidden sm:inline">
                            {step.type === 'event' ? `event:${step.matchValue}` : step.matchValue}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 tabular-nums shrink-0">
                          <strong className="text-sm text-[var(--bz-ink)]">
                            {formatNumber(step.visitors)} 人
                          </strong>
                          <Badge tone={idx === 0 ? 'accent' : step.stepRate >= 40 ? 'teal' : 'amber'}>
                            {idx === 0 ? '100%' : `留存 ${step.stepRate}%`}
                          </Badge>
                          {idx > 0 && step.dropoff > 0 && (
                            <span className="text-[11px] text-[var(--bz-rose)] hidden md:inline">
                              流失 {formatNumber(step.dropoff)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="h-3 rounded-full overflow-hidden bg-[var(--bz-surface-muted)]">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.max(step.visitors > 0 ? 4 : 0, step.overallRate)}%`,
                            background: 'linear-gradient(90deg, #0b69ff 0%, #06b6d4 100%)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            ))
          ) : (
            <Card>
              <EmptyState
                title="尚未配置转化漏斗"
                description="组合多个页面访问与自定义事件步骤，精准定位用户流失环节。"
                action={
                  <button type="button" onClick={() => setFunnelModal(true)} className="bz-btn-primary text-xs">
                    <Plus className="w-4 h-4" /> 创建第一个漏斗
                  </button>
                }
              />
            </Card>
          )}
        </div>
      )}

      {/* Goals */}
      {loadedTabs.goals && tab === 'goals' && (
        <Card className={`bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <CardHeader title="转化目标表现" icon={<Target className="w-4 h-4" />} />
          {goals.length ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {goals.map((g) => (
                <div
                  key={g.id}
                  className="rounded-xl border border-[var(--bz-border)] p-4 flex flex-col justify-between gap-3"
                  style={{ background: 'var(--bz-surface-hover)' }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--bz-ink)] truncate">{g.name}</div>
                      <div className="text-xs font-mono text-[var(--bz-ink-3)] mt-0.5 truncate">
                        {g.type === 'event' ? `event: ${g.matchValue}` : `path: ${g.matchValue}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteGoal(g.id)}
                      className="bz-btn-ghost p-1 text-[var(--bz-ink-3)] hover:text-[var(--bz-rose)]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-end justify-between tabular-nums pt-2 border-t border-[var(--bz-border)]">
                    <div>
                      <div className="text-2xl font-bold text-[var(--bz-ink)]">
                        {formatNumber(g.conversions)}
                      </div>
                      <div className="text-[11px] text-[var(--bz-ink-3)]">
                        {formatNumber(g.uniqueConverters)} 位独立转化访客
                      </div>
                    </div>
                    <Badge tone="teal">{g.conversionRate}% 转化率</Badge>
                  </div>
                  {g.byChannel && g.byChannel.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[var(--bz-border)]">
                      {g.byChannel.slice(0, 3).map((ch) => (
                        <span
                          key={ch.channel}
                          className="text-[10.5px] px-2 py-0.5 rounded-md bg-[var(--bz-surface)] border border-[var(--bz-border)] text-[var(--bz-ink-2)] tabular-nums"
                        >
                          {channelLabel(ch.channel)} {ch.share}%
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="还没有设置转化目标"
              description="定义关键页面访问或自定义点击事件，追踪每次推广与内容的真实转化效果。"
              action={
                <button type="button" onClick={() => setGoalModal(true)} className="bz-btn-primary text-xs">
                  <Plus className="w-4 h-4" /> 新建转化目标
                </button>
              }
            />
          )}
        </Card>
      )}

      {/* Custom Events */}
      {loadedTabs.events && tab === 'events' && (
        <div className={`grid lg:grid-cols-12 gap-5 bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <Card className="lg:col-span-6">
            <CardHeader
              title="自定义事件触发排行"
              subtitle="通过 baize.track() 或 data-baize-event 自动上报"
              icon={<Zap className="w-4 h-4" />}
            />
            {events.length ? (
              <div className="space-y-1.5">
                {events.map((ev) => {
                  const selected = activeEvent?.name === ev.name;
                  return (
                    <button
                      key={ev.name}
                      type="button"
                      onClick={() => setSelectedEvent(ev.name)}
                      className={`w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                        selected
                          ? 'bg-[var(--bz-accent-soft)] text-[var(--bz-accent)]'
                          : 'hover:bg-[var(--bz-surface-muted)]'
                      }`}
                    >
                      <span className="font-mono text-xs font-semibold">{ev.name}</span>
                      <div className="flex items-center gap-3 text-xs tabular-nums">
                        <span className="font-bold">{formatNumber(ev.count)} 次</span>
                        <span className="text-[var(--bz-ink-3)]">{formatNumber(ev.visitors)} UV</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <EmptyState title="尚未捕获自定义事件" />
            )}
          </Card>

          <Card className="lg:col-span-6 space-y-5">
            <CardHeader
              title={activeEvent ? `趋势与属性拆解 · ${activeEvent.name}` : '事件属性详情'}
              subtitle="每日触发趋势与携带的 props 参数分布"
              className="mb-1"
            />
            {activeEvent?.trend && activeEvent.trend.length > 1 && (
              <div className="rounded-xl border border-[var(--bz-border)] p-3">
                <TrendAreaChart
                  labels={activeEvent.trend.map((d) => d.day)}
                  values={activeEvent.trend.map((d) => d.count)}
                  seriesName={activeEvent.name}
                  height={150}
                />
              </div>
            )}
            {activeEvent && activeEvent.properties.length > 0 ? (
              <div className="space-y-4">
                {activeEvent.properties.map((prop) => (
                  <div key={prop.key} className="space-y-2">
                    <div className="text-xs font-mono font-semibold text-[var(--bz-ink-2)]">
                      props.{prop.key}
                    </div>
                    <div className="space-y-1">
                      {prop.topValues.map((tv) => (
                        <div
                          key={tv.value}
                          className="flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-[var(--bz-surface-hover)]"
                        >
                          <span className="font-mono truncate max-w-[260px]">{tv.value}</span>
                          <span className="tabular-nums font-semibold">{formatNumber(tv.count)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="该事件未附带额外属性" description="调用 baize.track('signup', { plan: 'pro' }) 即可在此查看属性分布。" />
            )}
          </Card>
        </div>
      )}

      {/* Cohort Retention Heatmap */}
      {loadedTabs.retention && tab === 'retention' && (
        <Card className={`bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <CardHeader
            title="访客日留存热力矩阵 (Day 0 – Day 7)"
            subtitle="按首次访问日期分群，颜色越深代表次日及多日回访率越高"
            icon={<Grid3X3 className="w-4 h-4" />}
          />
          {cohorts.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-center border-separate border-spacing-1 text-xs tabular-nums">
                <thead>
                  <tr className="text-[var(--bz-ink-3)] font-semibold">
                    <th className="text-left py-2 px-2">首次访问日</th>
                    <th className="py-2 px-2">新增人数</th>
                    {[0, 1, 2, 3, 4, 5, 6, 7].map((d) => (
                      <th key={d} className="py-2 px-2">
                        Day {d}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {cohorts.map((row) => (
                    <tr key={row.cohortDate}>
                      <td className="text-left py-2 px-2 font-medium text-[var(--bz-ink)] whitespace-nowrap">
                        {row.cohortDate}
                      </td>
                      <td className="py-2 px-2 font-semibold text-[var(--bz-ink-2)]">
                        {row.cohortSize}
                      </td>
                      {[0, 1, 2, 3, 4, 5, 6, 7].map((offset) => {
                        const cell = row.periods.find((p) => p.offset === offset);
                        if (!cell) {
                          return (
                            <td key={offset} className="py-2 px-2 rounded-lg text-[var(--bz-ink-3)]">
                              —
                            </td>
                          );
                        }
                        const alpha = offset === 0 ? 0.22 : Math.max(0.06, Math.min(0.85, cell.rate / 75));
                        return (
                          <td
                            key={offset}
                            className="py-2 px-2 rounded-lg font-semibold transition-transform duration-150 hover:scale-105"
                            style={{
                              background: `rgba(11, 105, 255, ${alpha})`,
                              color: alpha > 0.45 ? '#ffffff' : 'var(--bz-ink)',
                            }}
                            title={`${cell.retained} / ${row.cohortSize} 回访`}
                          >
                            {cell.rate}%
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="暂无留存群组数据" description="选择更长时间区间（如 14–30 天）以观察回访留存趋势。" />
          )}
        </Card>
      )}

      {/* User Journey Transitions */}
      {loadedTabs.journeys && tab === 'journeys' && (
        <Card className={`bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <CardHeader
            title="高频页面流转路径"
            subtitle="揭示访客在站内最常走的页面跳转路线（点击任意路径查看单页洞察）"
            icon={<GitBranch className="w-4 h-4" />}
          />
          {journeys.length ? (
            <div className="space-y-2.5">
              {journeys.map((j, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[var(--bz-border)] hover:border-[var(--bz-accent)]/40 transition-colors px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0 font-mono text-xs">
                    <button
                      type="button"
                      onClick={() => setInspectedPath(j.source)}
                      className="px-2.5 py-1 rounded-lg bg-[var(--bz-surface-muted)] hover:bg-[var(--bz-accent-soft)] hover:text-[var(--bz-accent)] transition-colors text-[var(--bz-ink)] truncate max-w-[240px]"
                    >
                      {j.source}
                    </button>
                    <ArrowRight className="w-4 h-4 text-[var(--bz-accent)] shrink-0" />
                    <button
                      type="button"
                      onClick={() => setInspectedPath(j.target)}
                      className="px-2.5 py-1 rounded-lg bg-[var(--bz-accent-soft)] text-[var(--bz-accent)] hover:opacity-85 transition-opacity font-semibold truncate max-w-[240px]"
                    >
                      {j.target}
                    </button>
                  </div>
                  <div className="flex items-center gap-3 text-xs tabular-nums shrink-0">
                    <strong className="text-[var(--bz-ink)]">{formatNumber(j.count)} 次跳转</strong>
                    <span className="text-[var(--bz-ink-3)] w-12 text-right">{j.share}%</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="暂无多页跳转记录" />
          )}
        </Card>
      )}

      {/* Create Goal Modal */}
      <Modal open={goalModal} onClose={() => setGoalModal(false)} title="新建转化目标">
        <form onSubmit={createGoal} className="space-y-3.5">
          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--bz-ink-2)]">目标名称</span>
            <input
              required
              value={goalForm.name}
              onChange={(e) => setGoalForm({ ...goalForm, name: e.target.value })}
              placeholder="例如：提交咨询表单 / 访问定价页"
              className="bz-input"
            />
          </label>
          <div className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--bz-ink-2)]">触发类型</span>
            <Select
              value={goalForm.type}
              onChange={(v) => setGoalForm({ ...goalForm, type: v })}
              ariaLabel="触发类型"
              options={[
                { value: 'event', label: '自定义事件 (baize.track)' },
                { value: 'pageview', label: '访问指定页面路径' },
              ]}
            />
          </div>
          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--bz-ink-2)]">
              {goalForm.type === 'event' ? '事件名称' : '页面路径（支持尾部 * 前缀匹配）'}
            </span>
            <input
              required
              value={goalForm.matchValue}
              onChange={(e) => setGoalForm({ ...goalForm, matchValue: e.target.value })}
              placeholder={goalForm.type === 'event' ? 'signup' : '/pricing'}
              className="bz-input font-mono"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setGoalModal(false)} className="bz-btn-ghost">
              取消
            </button>
            <button type="submit" className="bz-btn-primary">
              保存目标
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Funnel Modal */}
      <Modal open={funnelModal} onClose={() => setFunnelModal(false)} title="新建转化漏斗">
        <form onSubmit={createFunnel} className="space-y-4">
          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-[var(--bz-ink-2)]">漏斗名称</span>
            <input
              required
              value={funnelName}
              onChange={(e) => setFunnelName(e.target.value)}
              placeholder="例如：首页 → 定价页 → 完成注册"
              className="bz-input"
            />
          </label>
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--bz-ink-2)]">转化步骤（至少 2 步）</span>
              <button
                type="button"
                onClick={() =>
                  setFunnelSteps((prev) => [...prev, { label: `步骤 ${prev.length + 1}`, type: 'event', matchValue: '' }])
                }
                className="text-[var(--bz-accent)] font-semibold hover:underline"
              >
                + 增加步骤
              </button>
            </div>
            {funnelSteps.map((step, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-center">
                <input
                  required
                  value={step.label}
                  onChange={(e) =>
                    setFunnelSteps((prev) => prev.map((s, idx) => (idx === i ? { ...s, label: e.target.value } : s)))
                  }
                  placeholder="步骤名"
                  className="bz-input text-xs col-span-4"
                />
                <Select
                  size="sm"
                  value={step.type}
                  onChange={(v) =>
                    setFunnelSteps((prev) =>
                      prev.map((s, idx) => (idx === i ? { ...s, type: v } : s)),
                    )
                  }
                  className="col-span-3"
                  ariaLabel="步骤类型"
                  options={[
                    { value: 'pageview', label: '页面' },
                    { value: 'event', label: '事件' },
                  ]}
                />
                <input
                  required
                  value={step.matchValue}
                  onChange={(e) =>
                    setFunnelSteps((prev) =>
                      prev.map((s, idx) => (idx === i ? { ...s, matchValue: e.target.value } : s)),
                    )
                  }
                  placeholder={step.type === 'pageview' ? '/path' : 'event_name'}
                  className="bz-input text-xs font-mono col-span-4"
                />
                {funnelSteps.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setFunnelSteps((prev) => prev.filter((_, idx) => idx !== i))}
                    className="bz-btn-ghost p-1 text-[var(--bz-rose)] col-span-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFunnelModal(false)} className="bz-btn-ghost">
              取消
            </button>
            <button type="submit" className="bz-btn-primary">
              创建漏斗
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
