export function formatNumber(n: number | null | undefined, locale = 'zh-CN'): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  return Math.round(n).toLocaleString(locale);
}

export function formatCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.round(n).toLocaleString();
}

export function formatPercent(ratio: number | null | undefined, alreadyPercent = false, decimals = 2): string {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) return '—';
  const pct = alreadyPercent ? ratio : ratio * 100;
  return `${pct.toFixed(decimals)}%`;
}

export function formatDurationClock(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '—';
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDuration(seconds: number | null | undefined, lang: 'zh' | 'en' = 'zh'): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '—';
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (lang === 'en') {
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  }
  if (h > 0) return `${h}时${m}分`;
  if (m > 0) return `${m}分${s}秒`;
  return `${s}秒`;
}

export function formatDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDays(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return formatDateStr(d);
}

export function formatRelativeTime(ts: number | string, lang: 'zh' | 'en' = 'zh'): string {
  const time = typeof ts === 'number' ? ts : Date.parse(ts);
  if (!Number.isFinite(time)) return '—';
  const diffSec = Math.max(0, Math.floor((Date.now() - time) / 1000));
  if (diffSec < 10) return lang === 'en' ? 'just now' : '刚刚';
  if (diffSec < 60) return lang === 'en' ? `${diffSec}s ago` : `${diffSec} 秒前`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return lang === 'en' ? `${min}m ago` : `${min} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return lang === 'en' ? `${hr}h ago` : `${hr} 小时前`;
  const days = Math.floor(hr / 24);
  return lang === 'en' ? `${days}d ago` : `${days} 天前`;
}

export function formatTimeShort(ts: number | string): string {
  const d = new Date(ts);
  if (!Number.isFinite(+d)) return '—';
  return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
}

const COUNTRY_NAMES_ZH: Record<string, string> = {
  CN: '中国',
  HK: '中国香港',
  TW: '中国台湾',
  MO: '中国澳门',
  US: '美国',
  JP: '日本',
  SG: '新加坡',
  DE: '德国',
  GB: '英国',
  CA: '加拿大',
  AU: '澳大利亚',
  KR: '韩国',
  FR: '法国',
  NL: '荷兰',
  Unknown: '未知地区',
};

export function countryLabel(code: string, lang: 'zh' | 'en' = 'zh'): string {
  if (!code || code === 'Unknown') return lang === 'en' ? 'Unknown' : '未知地区';
  if (lang === 'en') return code;
  return COUNTRY_NAMES_ZH[code.toUpperCase()] ?? code;
}

const CHANNEL_NAMES: Record<string, { zh: string; en: string }> = {
  direct: { zh: '直接访问', en: 'Direct' },
  search: { zh: '搜索引擎', en: 'Organic Search' },
  ai: { zh: 'AI 助手推荐', en: 'AI Assistants' },
  social: { zh: '社交媒体', en: 'Social' },
  referral: { zh: '外部链接', en: 'Referral' },
  paid: { zh: '付费推广', en: 'Paid' },
};

export function channelLabel(key: string, lang: 'zh' | 'en' = 'zh'): string {
  return CHANNEL_NAMES[key]?.[lang] ?? key;
}

const DEVICE_NAMES: Record<string, { zh: string; en: string }> = {
  desktop: { zh: '电脑端', en: 'Desktop' },
  mobile: { zh: '移动端', en: 'Mobile' },
  tablet: { zh: '平板', en: 'Tablet' },
  other: { zh: '其他', en: 'Other' },
};

export function deviceLabel(key: string, lang: 'zh' | 'en' = 'zh'): string {
  return DEVICE_NAMES[key]?.[lang] ?? key;
}

const CHINA_PROVINCE_DISPLAY: Record<string, string> = {
  北京: '北京市',
  天津: '天津市',
  上海: '上海市',
  重庆: '重庆市',
  河北: '河北省',
  山西: '山西省',
  辽宁: '辽宁省',
  吉林: '吉林省',
  黑龙江: '黑龙江省',
  江苏: '江苏省',
  浙江: '浙江省',
  安徽: '安徽省',
  福建: '福建省',
  江西: '江西省',
  山东: '山东省',
  河南: '河南省',
  湖北: '湖北省',
  湖南: '湖南省',
  广东: '广东省',
  海南: '海南省',
  四川: '四川省',
  贵州: '贵州省',
  云南: '云南省',
  陕西: '陕西省',
  甘肃: '甘肃省',
  青海: '青海省',
  台湾: '台湾省',
  内蒙古: '内蒙古自治区',
  广西: '广西壮族自治区',
  西藏: '西藏自治区',
  宁夏: '宁夏回族自治区',
  新疆: '新疆维吾尔自治区',
  香港: '中国香港',
  澳门: '中国澳门',
};

export function isChinaProvinceKey(region: string, country?: string | null): boolean {
  if (country && country.toUpperCase() === 'CN') return true;
  const cleaned = region.replace(/(省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区)$/u, '').trim();
  return Boolean(CHINA_PROVINCE_DISPLAY[cleaned]);
}

export function provinceLabel(region: string, lang: 'zh' | 'en' = 'zh'): string {
  if (!region || region === 'Unknown') return lang === 'en' ? 'Unknown' : '未知省份';
  if (lang === 'en') return region;
  const cleaned = region.replace(/(省|市|壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区)$/u, '').trim();
  return CHINA_PROVINCE_DISPLAY[cleaned] ?? region;
}
