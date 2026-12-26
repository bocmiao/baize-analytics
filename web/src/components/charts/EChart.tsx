import React, { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts';
import { useApp } from '@/context/AppContext';

export function EChartBox({
  option,
  height = 290,
  onClick,
}: {
  option: echarts.EChartsOption;
  height?: number;
  onClick?: (params: { name?: string; value?: unknown; dataIndex?: number; componentType?: string }) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const { theme } = useApp();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = echarts.init(el, undefined, { renderer: 'canvas' });
    instanceRef.current = chart;

    const ro = new ResizeObserver(() => {
      chart.resize();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = instanceRef.current;
    if (!chart) return;
    chart.setOption(option, { replaceMerge: ['series'], lazyUpdate: true });
  }, [option, theme]);

  useEffect(() => {
    const chart = instanceRef.current;
    if (!chart || !onClick) return;
    const handler = (params: { name?: string; value?: unknown; dataIndex?: number; componentType?: string }) =>
      onClick(params);
    chart.on('click', handler as never);
    return () => {
      chart.off('click', handler as never);
    };
  }, [onClick]);

  return <div ref={containerRef} style={{ width: '100%', height }} />;
}

export function TrendAreaChart({
  labels,
  values,
  previousValues,
  seriesName,
  previousName = '上一周期',
  showLegend = false,
  height = 290,
  chartType = 'area',
  annotations,
  valueFormatter,
  onPointClick,
}: {
  labels: string[];
  values: Array<number | null>;
  previousValues?: Array<number | null> | null;
  seriesName: string;
  previousName?: string;
  showLegend?: boolean;
  height?: number;
  chartType?: 'area' | 'bar';
  annotations?: Array<{ date: string; title: string; category: string }>;
  valueFormatter?: (v: number) => string;
  onPointClick?: (index: number) => void;
}) {
  const { theme } = useApp();
  const isDark = theme === 'dark';
  const accent = isDark ? '#38bdf8' : '#0b69ff';
  const prevColor = isDark ? '#fb923c' : '#f59e0b';
  const gridLine = isDark ? 'rgba(148,163,184,0.1)' : 'rgba(15,23,42,0.06)';
  const axisText = isDark ? '#94a3b8' : '#64748b';

  // Match milestone annotations (YYYY-MM-DD) onto chart labels (MM-DD)
  const markPoints: Array<{ name: string; coord: [number, number]; value: string; itemStyle: { color: string } }> = [];
  const markLines: Array<{ xAxis: number; name: string }> = [];
  if (annotations?.length) {
    for (const note of annotations) {
      const shortDate = note.date.slice(5);
      const idx = labels.findIndex((l) => l === shortDate || l.startsWith(shortDate));
      if (idx >= 0) {
        const yVal = values[idx] ?? 0;
        const pinColor =
          note.category === 'campaign'
            ? '#0d9488'
            : note.category === 'incident'
              ? '#e11d48'
              : '#0b69ff';
        markPoints.push({
          name: note.title,
          coord: [idx, yVal],
          value: note.title,
          itemStyle: { color: pinColor },
        });
        markLines.push({ xAxis: idx, name: note.title });
      }
    }
  }

  const primarySeries: echarts.SeriesOption =
    chartType === 'bar'
      ? {
          id: 'primary-bar',
          name: seriesName,
          type: 'bar',
          cursor: onPointClick ? 'pointer' : 'default',
          barMaxWidth: 20,
          itemStyle: {
            borderRadius: [6, 6, 0, 0],
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: accent },
              { offset: 1, color: isDark ? '#0284c7' : '#38bdf8' },
            ]),
          },
          emphasis: {
            itemStyle: {
              shadowBlur: 12,
              shadowColor: isDark ? 'rgba(56,189,248,0.35)' : 'rgba(11,105,255,0.28)',
            },
          },
          data: values,
        }
      : {
          id: 'primary-area',
          name: seriesName,
          type: 'line',
          cursor: onPointClick ? 'pointer' : 'default',
          smooth: 0.35,
          showSymbol: values.length <= 24,
          symbolSize: 6,
          emphasis: {
            scale: 1.45,
            focus: 'series',
          },
          lineStyle: { width: 2.5, color: accent },
          itemStyle: { color: accent },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: isDark ? 'rgba(56,189,248,0.28)' : 'rgba(11,105,255,0.2)' },
              { offset: 1, color: isDark ? 'rgba(56,189,248,0.01)' : 'rgba(11,105,255,0.01)' },
            ]),
          },
          markLine: markLines.length
            ? {
                silent: true,
                symbol: 'none',
                lineStyle: { type: 'dotted', color: isDark ? 'rgba(56,189,248,0.45)' : 'rgba(11,105,255,0.35)', width: 1.5 },
                label: { show: false },
                data: markLines,
              }
            : undefined,
          markPoint: markPoints.length
            ? {
                symbol: 'pin',
                symbolSize: 28,
                label: { show: false },
                tooltip: {
                  formatter: (p: unknown) => {
                    const item = p as { name?: string };
                    return `<div style="font-weight:600">📌 里程碑标注</div><div>${item.name ?? ''}</div>`;
                  },
                },
                data: markPoints,
              }
            : undefined,
          data: values,
        };

  const option: echarts.EChartsOption = {
    animationDuration: 420,
    animationDurationUpdate: 380,
    animationEasing: 'cubicOut',
    animationEasingUpdate: 'cubicOut',
    legend:
      showLegend && previousValues && previousValues.length
        ? {
            top: 0,
            right: 8,
            icon: 'roundRect',
            itemWidth: 12,
            itemHeight: 3,
            textStyle: { color: axisText, fontSize: 11.5 },
            data: [seriesName, previousName],
          }
        : undefined,
    grid: { top: showLegend && previousValues?.length ? 34 : 24, right: 20, bottom: 28, left: 16, containLabel: true },
    tooltip: {
      trigger: 'axis',
      backgroundColor: isDark ? '#182235' : '#ffffff',
      borderColor: isDark ? 'rgba(148,163,184,0.2)' : 'rgba(15,23,42,0.08)',
      borderWidth: 1,
      padding: [10, 14],
      textStyle: { color: isDark ? '#f1f5f9' : '#0f172a', fontSize: 12 },
      axisPointer: {
        type: chartType === 'bar' ? 'shadow' : 'line',
        lineStyle: { color: accent, width: 1, type: 'dashed' },
      },
      valueFormatter: valueFormatter
        ? (v) => (typeof v === 'number' ? valueFormatter(v) : String(v ?? '—'))
        : undefined,
    },
    xAxis: {
      type: 'category',
      boundaryGap: chartType === 'bar',
      data: labels,
      axisLine: { lineStyle: { color: gridLine } },
      axisTick: { show: false },
      axisLabel: { color: axisText, fontSize: 11, margin: 10, hideOverlap: true },
    },
    yAxis: {
      type: 'value',
      splitNumber: 4,
      splitLine: { lineStyle: { color: gridLine } },
      axisLabel: {
        color: axisText,
        fontSize: 11,
        formatter: valueFormatter ? (v: number) => valueFormatter(v) : undefined,
      },
    },
    series: [
      primarySeries,
      ...(previousValues && previousValues.length
        ? [
            {
              id: 'previous-line',
              name: previousName,
              type: 'line' as const,
              smooth: 0.35,
              showSymbol: false,
              lineStyle: { width: 1.75, type: 'dashed' as const, color: prevColor },
              itemStyle: { color: prevColor },
              data: previousValues.slice(0, values.length),
            },
          ]
        : []),
    ],
  };

  return (
    <EChartBox
      option={option}
      height={height}
      onClick={
        onPointClick
          ? (p) => {
              if (p.componentType === 'series' && typeof p.dataIndex === 'number') {
                onPointClick(p.dataIndex);
              }
            }
          : undefined
      }
    />
  );
}

export function DonutChart({
  data,
  centerLabel,
  centerValue,
  height = 240,
}: {
  data: Array<{ name: string; value: number }>;
  centerLabel?: string;
  centerValue?: string;
  height?: number;
}) {
  const { theme } = useApp();
  const isDark = theme === 'dark';
  const palette = ['#0b69ff', '#06b6d4', '#0d9488', '#6366f1', '#f59e0b', '#ec4899'];

  const option: echarts.EChartsOption = {
    color: palette,
    tooltip: {
      trigger: 'item',
      backgroundColor: isDark ? '#182235' : '#ffffff',
      borderColor: isDark ? 'rgba(148,163,184,0.2)' : 'rgba(15,23,42,0.08)',
      textStyle: { color: isDark ? '#f1f5f9' : '#0f172a', fontSize: 12 },
      formatter: '{b}: <b>{c}</b> ({d}%)',
    },
    legend: {
      bottom: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: isDark ? '#94a3b8' : '#475569', fontSize: 11 },
    },
    title: centerValue
      ? {
          text: centerValue,
          subtext: centerLabel,
          left: 'center',
          top: '35%',
          textStyle: {
            fontSize: 18,
            fontWeight: 700,
            color: isDark ? '#f1f5f9' : '#0f172a',
          },
          subtextStyle: {
            fontSize: 11,
            color: isDark ? '#94a3b8' : '#64748b',
          },
        }
      : undefined,
    series: [
      {
        type: 'pie',
        radius: ['58%', '78%'],
        center: ['50%', '43%'],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 6,
          borderColor: isDark ? '#111827' : '#ffffff',
          borderWidth: 2,
        },
        label: { show: false },
        data,
      },
    ],
  };

  return <EChartBox option={option} height={height} />;
}

export function LivePulseBarChart({
  labels,
  values,
  height = 170,
}: {
  labels: string[];
  values: number[];
  height?: number;
}) {
  const { theme } = useApp();
  const isDark = theme === 'dark';
  const axisText = isDark ? '#94a3b8' : '#64748b';

  const option: echarts.EChartsOption = {
    animationDuration: 300,
    grid: { top: 12, right: 8, bottom: 24, left: 8, containLabel: true },
    tooltip: {
      trigger: 'axis',
      backgroundColor: isDark ? '#182235' : '#ffffff',
      borderColor: isDark ? 'rgba(148,163,184,0.2)' : 'rgba(15,23,42,0.08)',
      textStyle: { color: isDark ? '#f1f5f9' : '#0f172a', fontSize: 12 },
    },
    xAxis: {
      type: 'category',
      data: labels,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: axisText, fontSize: 10, interval: 4 },
    },
    yAxis: {
      type: 'value',
      splitNumber: 3,
      splitLine: { lineStyle: { color: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.05)' } },
      axisLabel: { color: axisText, fontSize: 10 },
    },
    series: [
      {
        name: '每分钟浏览量',
        type: 'bar',
        barMaxWidth: 14,
        itemStyle: {
          borderRadius: [5, 5, 0, 0],
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: '#0d9488' },
            { offset: 1, color: '#06b6d4' },
          ]),
        },
        data: values,
      },
    ],
  };

  return <EChartBox option={option} height={height} />;
}

let chinaMapPromise: Promise<boolean> | null = null;
function ensureChinaMapRegistered(): Promise<boolean> {
  if (echarts.getMap('baize-china')) return Promise.resolve(true);
  if (!chinaMapPromise) {
    chinaMapPromise = fetch('/api/geo/china.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((geoJson) => {
        if (!geoJson) return false;
        echarts.registerMap('baize-china', geoJson);
        return true;
      })
      .catch(() => false);
  }
  return chinaMapPromise;
}

const PROVINCE_SHORT_TO_GEO: Record<string, string> = {
  北京: '北京',
  天津: '天津',
  上海: '上海',
  重庆: '重庆',
  河北: '河北',
  山西: '山西',
  辽宁: '辽宁',
  吉林: '吉林',
  黑龙江: '黑龙江',
  江苏: '江苏',
  浙江: '浙江',
  安徽: '安徽',
  福建: '福建',
  江西: '江西',
  山东: '山东',
  河南: '河南',
  湖北: '湖北',
  湖南: '湖南',
  广东: '广东',
  海南: '海南',
  四川: '四川',
  贵州: '贵州',
  云南: '云南',
  陕西: '陕西',
  甘肃: '甘肃',
  青海: '青海',
  台湾: '台湾',
  内蒙古: '内蒙古',
  广西: '广西',
  西藏: '西藏',
  宁夏: '宁夏',
  新疆: '新疆',
  香港: '香港',
  澳门: '澳门',
};

const ENGLISH_TO_CN_PROVINCE: Record<string, string> = {
  beijing: '北京', tianjin: '天津', shanghai: '上海', chongqing: '重庆',
  hebei: '河北', shanxi: '山西', liaoning: '辽宁', jilin: '吉林',
  heilongjiang: '黑龙江', jiangsu: '江苏', zhejiang: '浙江', anhui: '安徽',
  fujian: '福建', jiangxi: '江西', shandong: '山东', henan: '河南',
  hubei: '湖北', hunan: '湖南', guangdong: '广东', hainan: '海南',
  sichuan: '四川', guizhou: '贵州', yunnan: '云南', shaanxi: '陕西',
  gansu: '甘肃', qinghai: '青海', taiwan: '台湾', 'inner mongolia': '内蒙古',
  neimenggu: '内蒙古', guangxi: '广西', tibet: '西藏', xizang: '西藏',
  ningxia: '宁夏', xinjiang: '新疆', 'hong kong': '香港', macau: '澳门', macao: '澳门',
};

function normalizeChinaRegionName(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (ENGLISH_TO_CN_PROVINCE[lower]) return ENGLISH_TO_CN_PROVINCE[lower];
  const cleaned = raw.replace(/(省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区)$/u, '').trim();
  return PROVINCE_SHORT_TO_GEO[cleaned] ?? cleaned;
}

export function ChinaGeoMap({
  data,
  height = 340,
  unitLabel = '访客数',
  onSelectRegion,
}: {
  data: Array<{ name: string; value: number }>;
  height?: number;
  unitLabel?: string;
  onSelectRegion?: (name: string) => void;
}) {
  const { theme } = useApp();
  const isDark = theme === 'dark';
  const [ready, setReady] = useState(() => Boolean(echarts.getMap('baize-china')));

  useEffect(() => {
    if (!ready) {
      void ensureChinaMapRegistered().then((ok) => {
        if (ok) setReady(true);
      });
    }
  }, [ready]);

  if (!ready) {
    return (
      <div
        className="flex items-center justify-center text-xs text-[var(--bz-ink-3)]"
        style={{ height }}
      >
        正在加载中国地域地图…
      </div>
    );
  }

  const normalized = data.map((d) => ({
    name: normalizeChinaRegionName(d.name),
    value: d.value,
    rawName: d.name,
  }));
  const maxVal = Math.max(...normalized.map((d) => d.value), 10);

  const option: echarts.EChartsOption = {
    tooltip: {
      trigger: 'item',
      backgroundColor: isDark ? '#182235' : '#ffffff',
      borderColor: isDark ? 'rgba(148,163,184,0.2)' : 'rgba(15,23,42,0.08)',
      textStyle: { color: isDark ? '#f1f5f9' : '#0f172a', fontSize: 12 },
      formatter: (params: unknown) => {
        const p = params as { name?: string; value?: number };
        const val = Number.isFinite(p.value) ? `${unitLabel}：<b>${p.value?.toLocaleString()}</b>` : '暂无访问';
        return `<div style="font-weight:600">${p.name || ''}</div><div>${val}</div>`;
      },
    },
    visualMap: {
      min: 0,
      max: maxVal,
      left: 12,
      bottom: 12,
      itemWidth: 10,
      itemHeight: 72,
      text: ['高', '低'],
      textStyle: { color: isDark ? '#94a3b8' : '#64748b', fontSize: 11 },
      inRange: {
        color: isDark
          ? ['#182235', '#1d4ed8', '#0284c7', '#38bdf8']
          : ['#eef2ff', '#93c5fd', '#2563eb', '#0b4fd6'],
      },
    },
    series: [
      {
        name: '地域浏览量',
        type: 'map',
        map: 'baize-china',
        roam: false,
        zoom: 1.18,
        emphasis: {
          label: { show: true, color: isDark ? '#fff' : '#0f172a', fontSize: 11 },
          itemStyle: { areaColor: '#06b6d4' },
        },
        itemStyle: {
          areaColor: isDark ? '#162033' : '#f1f5f9',
          borderColor: isDark ? '#283650' : '#cbd5e1',
          borderWidth: 0.7,
        },
        data: normalized,
      },
    ],
  };

  return (
    <EChartBox
      option={option}
      height={height}
      onClick={(p) => {
        if (p.name && onSelectRegion) onSelectRegion(p.name);
      }}
    />
  );
}
