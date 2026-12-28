import React, { useEffect, useState } from 'react';
import { Globe2, Laptop, Network, Users } from 'lucide-react';
import type { BreakdownItem } from '@shared/types';
import { apiFetch, buildQuery } from '@/lib/api';
import { useApp } from '@/context/AppContext';
import {
  BreakdownBarList,
  Card,
  CardHeader,
  EmptyState,
  LoadingSkeleton,
  SegmentedTabs,
} from '@/components/ui/Primitives';
import { ChinaGeoMap, DonutChart } from '@/components/charts/EChart';
import { BrowserIcon, CountryFlag, DeviceIcon, OsIcon } from '@/components/ui/BrandIcons';
import { countryLabel, deviceLabel, formatDuration, formatNumber, formatPercent } from '@/lib/format';

export function AudiencePage() {
  const { activeSite, from, to, filters, setFilter, refreshTick, lang } = useApp();
  const [tab, setTab] = useState<'geo' | 'tech' | 'engagement' | 'network'>('geo');
  const [geoLevel, setGeoLevel] = useState<'region' | 'city' | 'country'>('region');
  const [techDim, setTechDim] = useState<'device' | 'browser' | 'os' | 'screen' | 'language'>('browser');

  const [primary, setPrimary] = useState<BreakdownItem[]>([]);
  const [secondary, setSecondary] = useState<BreakdownItem[]>([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeSite) return;
    setLoading(true);
    const load = (dimension: string) =>
      apiFetch<{ items: BreakdownItem[] }>(
        `/api/sites/${activeSite.id}/analytics/breakdown${buildQuery({ from, to, dimension, limit: 80, ...filters })}`,
      ).then((r) => r.items);

    if (tab === 'geo') {
      Promise.all([load('region'), load(geoLevel)])
        .then(([regions, current]) => {
          setPrimary(regions);
          setSecondary(current);
        })
        .finally(() => {
          setHasLoaded(true);
          setLoading(false);
        });
    } else if (tab === 'tech') {
      Promise.all([load('device'), load(techDim)])
        .then(([devices, current]) => {
          setPrimary(devices);
          setSecondary(current);
        })
        .finally(() => {
          setHasLoaded(true);
          setLoading(false);
        });
    } else if (tab === 'engagement') {
      Promise.all([load('visitorType'), load('depth'), load('duration')])
        .then(([vType, depth, dur]) => {
          setPrimary(vType);
          setSecondary([...depth.map((d) => ({ ...d, extra: { group: 'depth' } })), ...dur.map((d) => ({ ...d, extra: { group: 'duration' } }))]);
        })
        .finally(() => {
          setHasLoaded(true);
          setLoading(false);
        });
    } else {
      Promise.all([load('ip'), load('isp')])
        .then(([ips, isps]) => {
          setPrimary(ips);
          setSecondary(isps);
        })
        .finally(() => {
          setHasLoaded(true);
          setLoading(false);
        });
    }
  }, [activeSite, tab, geoLevel, techDim, from, to, filters, refreshTick]);

  if (!activeSite) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'geo', label: '地域与地图' },
            { value: 'tech', label: '设备与浏览器' },
            { value: 'engagement', label: '新老访客与粘性' },
            { value: 'network', label: '运营商与网段 IP' },
          ]}
        />

        {tab === 'geo' && (
          <SegmentedTabs
            size="sm"
            value={geoLevel}
            onChange={setGeoLevel}
            options={[
              { value: 'region', label: '省市' },
              { value: 'city', label: '城市' },
              { value: 'country', label: '国家 / 地区' },
            ]}
          />
        )}

        {tab === 'tech' && (
          <SegmentedTabs
            size="sm"
            value={techDim}
            onChange={setTechDim}
            options={[
              { value: 'browser', label: '浏览器' },
              { value: 'os', label: '操作系统' },
              { value: 'device', label: '设备类型' },
              { value: 'screen', label: '分辨率' },
              { value: 'language', label: '语言' },
            ]}
          />
        )}
      </div>

      {loading && !hasLoaded && <Card><LoadingSkeleton rows={6} /></Card>}

      {hasLoaded && tab === 'geo' && (
        <div className={`grid lg:grid-cols-12 gap-5 bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <Card className="lg:col-span-7">
            <CardHeader
              title="全国省市访问热度图"
              subtitle="点击省份区域即可下钻筛选"
              icon={<Globe2 className="w-4 h-4" />}
            />
            <ChinaGeoMap
              data={primary.map((r) => ({ name: r.label, value: r.pv }))}
              height={400}
              onSelectRegion={(name) => setFilter('region', name)}
            />
          </Card>

          <Card className="lg:col-span-5">
            <CardHeader
              title={geoLevel === 'country' ? '国家 / 地区排行' : geoLevel === 'city' ? '热门城市排行' : '省市访问排行'}
              subtitle="点击条目交叉筛选（再次点击取消）"
            />
            <BreakdownBarList
              items={secondary.map((item) => ({
                key: item.key,
                label: geoLevel === 'country' ? countryLabel(item.key, lang) : item.label,
                icon:
                  geoLevel === 'country' ? (
                    <CountryFlag code={item.key} size={15} />
                  ) : undefined,
                value: item.pv,
                share: item.share,
                subText: `${item.uv} UV`,
              }))}
              activeKey={
                geoLevel === 'country'
                  ? filters.country
                  : geoLevel === 'city'
                    ? filters.city
                    : filters.region
              }
              onSelect={(item) => {
                if (geoLevel === 'country') setFilter('country', item.key);
                else if (geoLevel === 'city') setFilter('city', item.key);
                else setFilter('region', item.key);
              }}
              maxItems={14}
            />
          </Card>
        </div>
      )}

      {hasLoaded && tab === 'tech' && (
        <div className={`grid lg:grid-cols-12 gap-5 bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <Card className="lg:col-span-5">
            <CardHeader title="终端形态分布" icon={<Laptop className="w-4 h-4" />} />
            <DonutChart
              data={primary.map((d) => ({ name: deviceLabel(d.key, lang), value: d.pv }))}
              height={260}
            />
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader title="环境维度详情" subtitle="点击浏览器、系统或设备交叉筛选（再次点击取消）" />
            <BreakdownBarList
              items={secondary.map((i) => ({
                key: i.key,
                label: techDim === 'device' ? deviceLabel(i.key, lang) : i.label,
                icon:
                  techDim === 'browser' ? (
                    <BrowserIcon name={i.key} size={15} />
                  ) : techDim === 'os' ? (
                    <OsIcon name={i.key} size={15} />
                  ) : techDim === 'device' ? (
                    <DeviceIcon type={i.key} size={15} className="text-[var(--bz-ink-2)]" />
                  ) : undefined,
                value: i.pv,
                share: i.share,
                subText: `${i.uv} UV`,
              }))}
              activeKey={
                techDim === 'device'
                  ? filters.device
                  : techDim === 'browser'
                    ? filters.browser
                    : techDim === 'os'
                      ? filters.os
                      : undefined
              }
              onSelect={(item) => {
                if (techDim === 'device') setFilter('device', item.key);
                else if (techDim === 'browser') setFilter('browser', item.key);
                else if (techDim === 'os') setFilter('os', item.key);
              }}
              maxItems={12}
            />
          </Card>
        </div>
      )}

      {hasLoaded && tab === 'engagement' && (
        <div className={`space-y-5 bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <div className="grid lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-5">
              <CardHeader title="新老访客构成" icon={<Users className="w-4 h-4" />} />
              <DonutChart
                data={primary.map((item) => ({ name: item.label, value: item.uv }))}
                height={240}
              />
            </Card>
            <Card className="lg:col-span-7">
              <CardHeader title="新老访客质量对比" />
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--bz-border)] text-[11px] text-[var(--bz-ink-3)]">
                      <th className="py-2 pr-4">访客类别</th>
                      <th className="py-2 px-3 text-right">独立访客</th>
                      <th className="py-2 px-3 text-right">浏览量</th>
                      <th className="py-2 px-3 text-right">跳出率</th>
                      <th className="py-2 pl-3 text-right">平均时长</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--bz-border)] text-[13px] tabular-nums">
                    {primary.map((item) => (
                      <tr
                        key={item.key}
                        onClick={() => setFilter('visitorType', item.key as 'new' | 'returning')}
                        className="cursor-pointer hover:bg-[var(--bz-surface-hover)]"
                      >
                        <td className="py-3 pr-4 font-semibold">{item.label}</td>
                        <td className="py-3 px-3 text-right">{formatNumber(item.uv)}</td>
                        <td className="py-3 px-3 text-right">{formatNumber(item.pv)}</td>
                        <td className="py-3 px-3 text-right">{formatPercent(item.bounceRate)}</td>
                        <td className="py-3 pl-3 text-right">{formatDuration(item.avgDuration, lang)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <Card>
              <CardHeader title="单次会话访问深度" subtitle="按会话浏览页数分桶" />
              <BreakdownBarList
                items={secondary
                  .filter((s) => s.extra?.group === 'depth')
                  .map((s) => ({ key: s.key, label: s.label, value: s.sessions, share: s.share }))}
              />
            </Card>
            <Card>
              <CardHeader title="单次会话停留时长" subtitle="按有效阅读时长分桶" />
              <BreakdownBarList
                items={secondary
                  .filter((s) => s.extra?.group === 'duration')
                  .map((s) => ({ key: s.key, label: s.label, value: s.sessions, share: s.share }))}
                barColor="var(--bz-teal)"
              />
            </Card>
          </div>
        </div>
      )}

      {hasLoaded && tab === 'network' && (
        <div className={`grid lg:grid-cols-12 gap-5 bz-tab-enter transition-opacity duration-150 ${loading ? 'opacity-75' : 'opacity-100'}`}>
          <Card className="lg:col-span-5">
            <CardHeader title="网络运营商分布" icon={<Network className="w-4 h-4" />} />
            <BreakdownBarList
              items={secondary.map((i) => ({ key: i.key, label: i.label, value: i.pv, share: i.share }))}
              maxItems={10}
            />
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader title="脱敏访问网段 (IP)" subtitle="出于隐私保护仅展示 /24 或 /48 网段" />
            {primary.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--bz-border)] text-[11px] text-[var(--bz-ink-3)]">
                      <th className="py-2 pr-3">脱敏网段</th>
                      <th className="py-2 px-3">归属地</th>
                      <th className="py-2 px-3">运营商</th>
                      <th className="py-2 px-3 text-right">PV</th>
                      <th className="py-2 pl-3 text-right">会话</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--bz-border)] text-xs tabular-nums">
                    {primary.slice(0, 30).map((item) => (
                      <tr key={item.key}>
                        <td className="py-2.5 pr-3 font-mono font-medium text-[var(--bz-ink)]">
                          {item.key}
                        </td>
                        <td className="py-2.5 px-3 text-[var(--bz-ink-2)]">
                          {countryLabel(String(item.extra?.country ?? ''), lang)}
                          {item.extra?.region && item.extra.region !== 'Unknown'
                            ? ` · ${item.extra.region}`
                            : ''}
                        </td>
                        <td className="py-2.5 px-3 text-[var(--bz-ink-3)]">
                          {String(item.extra?.isp ?? '—')}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold">{formatNumber(item.pv)}</td>
                        <td className="py-2.5 pl-3 text-right">{formatNumber(item.sessions)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="暂无网段记录" />
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
