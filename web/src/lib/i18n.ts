export type Lang = 'zh' | 'en';

const DICT: Record<string, { zh: string; en: string }> = {
  brandName: { zh: '白泽统计', en: 'Baize Analytics' },
  brandTag: { zh: 'BAIZE 2.0', en: 'BAIZE 2.0' },
  // Navigation clusters
  groupInsights: { zh: '实时与洞察', en: 'Insights' },
  groupAnalysis: { zh: '多维分析', en: 'Analytics' },
  groupIntelligence: { zh: '智能与体检', en: 'Intelligence' },
  groupManage: { zh: '工作台管理', en: 'Workspace' },
  // Pages
  navOverview: { zh: '数据概览', en: 'Overview' },
  navRealtime: { zh: '实时大屏', en: 'Realtime' },
  navTraffic: { zh: '流量与明细', en: 'Traffic' },
  navAcquisition: { zh: '来源与推广', en: 'Acquisition' },
  navContent: { zh: '内容与性能', en: 'Content' },
  navAudience: { zh: '访客与地域', en: 'Audience' },
  navBehavior: { zh: '转化与行为', en: 'Behavior' },
  navSeo: { zh: 'SEO 体检', en: 'SEO Audit' },
  navAi: { zh: '白泽 AI', en: 'Baize AI' },
  navSites: { zh: '全站汇总', en: 'Portfolio Summary' },
  navSettings: { zh: '站点设置', en: 'Settings' },
  // KPIs
  pv: { zh: '浏览量 (PV)', en: 'Pageviews' },
  uv: { zh: '独立访客 (UV)', en: 'Visitors' },
  uniqueIps: { zh: '独立 IP', en: 'Unique IPs' },
  sessions: { zh: '会话数', en: 'Sessions' },
  bounceRate: { zh: '跳出率', en: 'Bounce Rate' },
  avgDuration: { zh: '平均时长', en: 'Avg Duration' },
  conversions: { zh: '目标转化', en: 'Conversions' },
  // Date presets
  today: { zh: '今天', en: 'Today' },
  yesterday: { zh: '昨天', en: 'Yesterday' },
  last7d: { zh: '近 7 天', en: '7D' },
  last30d: { zh: '近 30 天', en: '30D' },
  last90d: { zh: '近 90 天', en: '90D' },
  comparePrev: { zh: '对比上期', en: 'Compare' },
  refresh: { zh: '刷新', en: 'Refresh' },
  clearFilters: { zh: '清除筛选', en: 'Clear filters' },
  signOut: { zh: '退出登录', en: 'Sign out' },
  addSite: { zh: '添加站点', en: 'Add Site' },
  loadDemo: { zh: '生成演示站点', en: 'Create Demo Site' },
  onlineNow: { zh: '当前在线', en: 'Online' },
};

export function createTranslator(lang: Lang) {
  return (key: string, fallback?: string): string => {
    const hit = DICT[key];
    if (hit) return hit[lang];
    return fallback ?? key;
  };
}
