import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Link2,
  Plus,
  QrCode,
  Search,
  Trash2,
} from 'lucide-react';
import type { BreakdownItem, CampaignItem } from '@shared/types';
import { apiFetch, buildQuery } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import {
  Badge,
  BreakdownBarList,
  Card,
  CardHeader,
  EmptyState,
  FormField,
  LoadingSkeleton,
  Modal,
  SegmentedTabs,
  SortableTh,
} from '@/components/ui/Primitives';

const UTM_PRESETS = [
  { label: '微信公众号', src: 'wechat', med: 'article' },
  { label: '小红书', src: 'xiaohongshu', med: 'post' },
  { label: '知乎专栏', src: 'zhihu', med: 'article' },
  { label: '掘金社区', src: 'juejin', med: 'article' },
  { label: 'GitHub README', src: 'github', med: 'readme' },
  { label: '哔哩哔哩', src: 'bilibili', med: 'video' },
  { label: '邮件周刊', src: 'newsletter', med: 'email' },
];
import { DonutChart } from '@/components/charts/EChart';
import { ReferrerIcon } from '@/components/ui/BrandIcons';
import { channelLabel, formatDuration, formatNumber, formatPercent } from '@/lib/format';

export function AcquisitionPage() {
  const { activeSite, from, to, filters, setFilter, refreshTick, lang, notify } = useApp();
  const [tab, setTab] = useState<'sources' | 'utm' | 'builder'>('sources');
  const [sourceDim, setSourceDim] = useState<'channel' | 'referrer' | 'searchEngine'>('channel');
  const [utmDim, setUtmDim] = useState<'utm_campaign' | 'utm_source' | 'utm_medium'>('utm_campaign');

  const [items, setItems] = useState<BreakdownItem[]>([]);
  const [itemsReady, setItemsReady] = useState(false);
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
  const [campaignsReady, setCampaignsReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<'pv' | 'uv' | 'sessions' | 'share' | 'bounceRate' | 'avgDuration'>('pv');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const handleSort = (key: typeof sortBy) => {
    if (sortBy === key) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortBy(key);
      setSortDir('desc');
    }
  };

  const [creating, setCreating] = useState(false);
  const [qrModal, setQrModal] = useState<{ title: string; url: string; dataUrl: string } | null>(null);
  const [copiedId, setCopiedId] = useState('');

  const [form, setForm] = useState({
    name: '',
    targetUrl: '',
    utmSource: '',
    utmMedium: '',
    utmCampaign: '',
  });

  useEffect(() => {
    if (!activeSite) return;
    setLoading(true);
    if (tab === 'builder') {
      apiFetch<{ campaigns: CampaignItem[] }>(`/api/sites/${activeSite.id}/campaigns`)
        .then((res) => {
          setCampaigns(res.campaigns);
          setCampaignsReady(true);
        })
        .finally(() => setLoading(false));
    } else {
      const dimension = tab === 'sources' ? sourceDim : utmDim;
      const qs = buildQuery({ from, to, dimension, limit: 80, ...filters });
      apiFetch<{ items: BreakdownItem[] }>(`/api/sites/${activeSite.id}/analytics/breakdown${qs}`)
        .then((res) => {
          setItems(res.items);
          setItemsReady(true);
        })
        .finally(() => setLoading(false));
    }
  }, [activeSite, tab, sourceDim, utmDim, from, to, filters, refreshTick]);

  const sortedItems = useMemo(() => {
    const factor = sortDir === 'desc' ? -1 : 1;
    return items.slice().sort((a, b) => (a[sortBy] - b[sortBy]) * factor);
  }, [items, sortBy, sortDir]);

  if (!activeSite) return null;

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/api/sites/${activeSite!.id}/campaigns`, {
        method: 'POST',
        body: form,
      });
      notify('推广链接已保存', 'success');
      setCreating(false);
      setForm({ name: '', targetUrl: `https://${activeSite!.domain}/`, utmSource: '', utmMedium: '', utmCampaign: '' });
      const res = await apiFetch<{ campaigns: CampaignItem[] }>(`/api/sites/${activeSite!.id}/campaigns`);
      setCampaigns(res.campaigns);
    } catch (err) {
      notify(err instanceof Error ? err.message : '创建失败', 'error');
    }
  }

  async function handleDeleteCampaign(id: string) {
    await apiFetch(`/api/sites/${activeSite!.id}/campaigns/${id}`, { method: 'DELETE' });
    setCampaigns((prev) => prev.filter((c) => c.id !== id));
    notify('已删除推广链接', 'info');
  }

  async function openQr(c: CampaignItem) {
    try {
      const res = await apiFetch<{ dataUrl: string }>(`/api/qrcode${buildQuery({ url: c.fullUrl })}`);
      setQrModal({ title: c.name, url: c.fullUrl, dataUrl: res.dataUrl });
    } catch {
      notify('二维码生成失败', 'error');
    }
  }

  function copyLink(id: string, url: string) {
    void navigator.clipboard?.writeText(url);
    setCopiedId(id);
    notify('已复制推广链接', 'success');
    setTimeout(() => setCopiedId(''), 1800);
  }

  const handleRowFilter = (item: BreakdownItem) => {
    if (tab === 'sources') {
      if (sourceDim === 'channel') setFilter('channel', item.key);
      else if (sourceDim === 'referrer' && item.key !== '(直接访问)') setFilter('referrer', item.key);
    } else {
      if (utmDim === 'utm_campaign') setFilter('utmCampaign', item.key);
      else if (utmDim === 'utm_source') setFilter('utmSource', item.key);
      else setFilter('utmMedium', item.key);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'sources', label: '流量来源与引擎' },
            { value: 'utm', label: 'UTM 推广效果' },
            { value: 'builder', label: '推广链接与二维码' },
          ]}
        />

        {tab === 'sources' && (
          <SegmentedTabs
            size="sm"
            value={sourceDim}
            onChange={setSourceDim}
            options={[
              { value: 'channel', label: '来源渠道' },
              { value: 'referrer', label: '来路域名' },
              { value: 'searchEngine', label: '搜索 / AI 引擎' },
            ]}
          />
        )}

        {tab === 'utm' && (
          <SegmentedTabs
            size="sm"
            value={utmDim}
            onChange={setUtmDim}
            options={[
              { value: 'utm_campaign', label: 'Campaign 活动' },
              { value: 'utm_source', label: 'Source 来源' },
              { value: 'utm_medium', label: 'Medium 媒介' },
            ]}
          />
        )}

        {tab === 'builder' && (
          <button
            type="button"
            onClick={() => {
              setForm({
                name: '',
                targetUrl: `https://${activeSite.domain}/`,
                utmSource: '',
                utmMedium: 'social',
                utmCampaign: '',
              });
              setCreating(true);
            }}
            className="bz-btn-primary text-xs py-2"
          >
            <Plus className="w-4 h-4" />
            新建推广链接
          </button>
        )}
      </div>

      {loading && ((tab === 'builder' && !campaignsReady) || (tab !== 'builder' && !itemsReady)) && (
        <Card>
          <LoadingSkeleton rows={6} />
        </Card>
      )}

      {tab !== 'builder' && itemsReady && (
        <div className={`space-y-5 bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <div className="grid lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-5">
              <CardHeader
                title={tab === 'sources' ? '来源占比分布' : 'UTM 占比分布'}
                icon={tab === 'sources' ? <Compass className="w-4 h-4" /> : <Search className="w-4 h-4" />}
              />
              {items.length ? (
                <DonutChart
                  data={items.slice(0, 6).map((i) => ({
                    name: sourceDim === 'channel' && tab === 'sources' ? channelLabel(i.key, lang) : i.label,
                    value: i.pv,
                  }))}
                  height={250}
                />
              ) : (
                <EmptyState title="暂无来源数据" />
              )}
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader title="核心贡献排行" subtitle="点击任意条目即可联动交叉筛选（再次点击取消）" />
              <BreakdownBarList
                items={items.map((i) => ({
                  key: i.key,
                  label: sourceDim === 'channel' && tab === 'sources' ? channelLabel(i.key, lang) : i.label,
                  icon:
                    tab === 'sources' ? (
                      <ReferrerIcon
                        host={sourceDim === 'channel' ? (i.key === 'direct' ? '(direct)' : i.key) : i.key}
                        channel={sourceDim === 'channel' ? i.key : String(i.extra?.channel || '')}
                        size={15}
                      />
                    ) : undefined,
                  value: i.pv,
                  share: i.share,
                  subText: `${i.uv} UV`,
                }))}
                activeKey={
                  tab === 'sources'
                    ? sourceDim === 'channel'
                      ? filters.channel
                      : sourceDim === 'referrer'
                        ? filters.referrer
                        : undefined
                    : utmDim === 'utm_campaign'
                      ? filters.utmCampaign
                      : utmDim === 'utm_source'
                        ? filters.utmSource
                        : filters.utmMedium
                }
                onSelect={(clicked) => {
                  const found = items.find((i) => i.key === clicked.key);
                  if (found) handleRowFilter(found);
                }}
                maxItems={8}
              />
            </Card>
          </div>

          <Card>
            <CardHeader title="完整指标明细表" subtitle={`共 ${items.length} 项 · 点击表头按任意列排序`} />
            {sortedItems.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--bz-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--bz-ink-3)]">
                      <th className="py-2.5 pr-4">名称</th>
                      <SortableTh label="浏览量 (PV)" sortKey="pv" currentKey={sortBy} direction={sortDir} onSort={handleSort} className="py-2.5 px-3" />
                      <SortableTh label="独立访客 (UV)" sortKey="uv" currentKey={sortBy} direction={sortDir} onSort={handleSort} className="py-2.5 px-3" />
                      <SortableTh label="会话数" sortKey="sessions" currentKey={sortBy} direction={sortDir} onSort={handleSort} className="py-2.5 px-3" />
                      <SortableTh label="占比" sortKey="share" currentKey={sortBy} direction={sortDir} onSort={handleSort} className="py-2.5 px-3" />
                      <SortableTh label="跳出率" sortKey="bounceRate" currentKey={sortBy} direction={sortDir} onSort={handleSort} className="py-2.5 px-3" />
                      <SortableTh label="平均时长" sortKey="avgDuration" currentKey={sortBy} direction={sortDir} onSort={handleSort} className="py-2.5 pl-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--bz-border)] text-[13px] tabular-nums">
                    {sortedItems.map((item) => (
                      <tr
                        key={item.key}
                        onClick={() => handleRowFilter(item)}
                        className="cursor-pointer hover:bg-[var(--bz-surface-hover)] transition-colors"
                      >
                        <td className="py-2.5 pr-4 font-medium text-[var(--bz-ink)]">
                          {sourceDim === 'channel' && tab === 'sources'
                            ? channelLabel(item.key, lang)
                            : item.label}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold">{formatNumber(item.pv)}</td>
                        <td className="py-2.5 px-3 text-right">{formatNumber(item.uv)}</td>
                        <td className="py-2.5 px-3 text-right">{formatNumber(item.sessions)}</td>
                        <td className="py-2.5 px-3 text-right">{item.share}%</td>
                        <td className="py-2.5 px-3 text-right">{formatPercent(item.bounceRate)}</td>
                        <td className="py-2.5 pl-3 text-right">{formatDuration(item.avgDuration, lang)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="当前筛选范围暂无 UTM 或来源数据" />
            )}
          </Card>
        </div>
      )}

      {tab === 'builder' && campaignsReady && (
        <Card className={`bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <CardHeader
            title="已保存的 UTM 推广链接"
            subtitle="统一管理投放链接并生成本地高清二维码"
            icon={<Link2 className="w-4 h-4" />}
          />
          {campaigns.length ? (
            <div className="space-y-3">
              {campaigns.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-[var(--bz-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{ background: 'var(--bz-surface-hover)' }}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-[var(--bz-ink)]">{c.name}</span>
                      <Badge tone="accent">source: {c.utmSource}</Badge>
                      {c.utmMedium && <Badge tone="neutral">medium: {c.utmMedium}</Badge>}
                      {c.utmCampaign && <Badge tone="teal">campaign: {c.utmCampaign}</Badge>}
                    </div>
                    <div className="font-mono text-xs text-[var(--bz-ink-2)] truncate" title={c.fullUrl}>
                      {c.fullUrl}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyLink(c.id, c.fullUrl)}
                      className="bz-btn-secondary py-1.5 px-3 text-xs"
                    >
                      {copiedId === c.id ? <Check className="w-3.5 h-3.5 text-[var(--bz-teal)]" /> : <Copy className="w-3.5 h-3.5" />}
                      复制
                    </button>
                    <button
                      type="button"
                      onClick={() => void openQr(c)}
                      className="bz-btn-secondary py-1.5 px-3 text-xs"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      二维码
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteCampaign(c.id)}
                      className="bz-btn-ghost p-1.5 text-[var(--bz-ink-3)] hover:text-[var(--bz-rose)]"
                      aria-label="删除"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="还没有保存的推广链接"
              description="通过 UTM 链接追踪公众号、知乎、GitHub、小红书或投放广告带来的真实访问与转化。"
              action={
                <button
                  type="button"
                  onClick={() => {
                    setForm({ name: '', targetUrl: `https://${activeSite.domain}/`, utmSource: '', utmMedium: '', utmCampaign: '' });
                    setCreating(true);
                  }}
                  className="bz-btn-primary text-xs"
                >
                  <Plus className="w-4 h-4" />
                  创建第一条推广链接
                </button>
              }
            />
          )}
        </Card>
      )}

      <Modal open={creating} onClose={() => setCreating(false)} title="新建 UTM 推广链接">
        <form onSubmit={handleCreateCampaign} className="space-y-4">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-[var(--bz-ink-2)]">常用投放渠道一键填入</div>
            <div className="flex flex-wrap gap-1.5">
              {UTM_PRESETS.map((p) => {
                const active = form.utmSource === p.src;
                return (
                  <button
                    key={p.src}
                    type="button"
                    onClick={() =>
                      setForm((prev) => {
                        const isAutoRemark =
                          !prev.name || UTM_PRESETS.some((item) => prev.name === `${item.label}推广`);
                        return {
                          ...prev,
                          name: isAutoRemark ? `${p.label}推广` : prev.name,
                          utmSource: p.src,
                          utmMedium: p.med,
                        };
                      })
                    }
                    className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                      active
                        ? 'border-[var(--bz-accent)] bg-[var(--bz-accent-soft)] text-[var(--bz-accent)] font-semibold'
                        : 'border-[var(--bz-border)] text-[var(--bz-ink-2)] hover:border-[var(--bz-accent)] hover:text-[var(--bz-accent)]'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          <FormField label="推广链接备注名">
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="例如：公众号首发文章底部链接"
              className="bz-input"
            />
          </FormField>

          <FormField label="目标着陆页 URL">
            <input
              required
              type="url"
              value={form.targetUrl}
              onChange={(e) => setForm({ ...form, targetUrl: e.target.value })}
              className="bz-input font-mono text-xs"
            />
          </FormField>

          <div className="grid grid-cols-3 gap-2.5">
            <FormField label="utm_source *">
              <input
                required
                value={form.utmSource}
                onChange={(e) => setForm({ ...form, utmSource: e.target.value })}
                placeholder="wechat"
                className="bz-input font-mono text-xs"
              />
            </FormField>
            <FormField label="utm_medium">
              <input
                value={form.utmMedium}
                onChange={(e) => setForm({ ...form, utmMedium: e.target.value })}
                placeholder="article"
                className="bz-input font-mono text-xs"
              />
            </FormField>
            <FormField label="utm_campaign">
              <input
                value={form.utmCampaign}
                onChange={(e) => setForm({ ...form, utmCampaign: e.target.value })}
                placeholder="v2_launch"
                className="bz-input font-mono text-xs"
              />
            </FormField>
          </div>

          {form.targetUrl && form.utmSource && (
            <div className="rounded-xl bg-[var(--bz-surface-hover)] border border-[var(--bz-border)] p-3 text-xs space-y-1">
              <div className="text-[11px] font-semibold text-[var(--bz-ink-3)]">实时生成链接预览</div>
              <div className="font-mono text-[var(--bz-accent)] break-all">
                {(() => {
                  try {
                    const u = new URL(form.targetUrl);
                    if (form.utmSource) u.searchParams.set('utm_source', form.utmSource);
                    if (form.utmMedium) u.searchParams.set('utm_medium', form.utmMedium);
                    if (form.utmCampaign) u.searchParams.set('utm_campaign', form.utmCampaign);
                    return u.toString();
                  } catch {
                    return form.targetUrl;
                  }
                })()}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreating(false)} className="bz-btn-ghost">
              取消
            </button>
            <button type="submit" className="bz-btn-primary">
              保存推广链接
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(qrModal)} onClose={() => setQrModal(null)} title={qrModal?.title || '推广二维码'} maxWidth="max-w-sm">
        {qrModal && (
          <div className="flex flex-col items-center text-center space-y-4">
            <img src={qrModal.dataUrl} alt="推广二维码" className="w-56 h-56 rounded-2xl border border-[var(--bz-border)] p-2 bg-white" />
            <p className="text-xs font-mono text-[var(--bz-ink-2)] break-all">{qrModal.url}</p>
            <a href={qrModal.dataUrl} download={`${qrModal.title}.png`} className="bz-btn-primary text-xs w-full">
              下载 PNG 二维码
            </a>
          </div>
        )}
      </Modal>
    </div>
  );
}
