/** Shared domain types & API response contracts for Baize Analytics v2. */

export type PrivacyMode = 'standard' | 'cookieless';
export type UserRole = 'owner' | 'admin' | 'analyst' | 'viewer';
export type EventType = 'pageview' | 'event' | 'heartbeat' | 'vitals' | 'revenue' | 'identify';
export type Granularity = 'hour' | 'day' | 'week' | 'month';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  createdAt: string;
}

export interface SiteConfig {
  allowedHosts: string[];
  excludedIps: string[];
  consentRequired: boolean;
  vitalsEnabled: boolean;
  sessionTimeoutMinutes: number;
  aiReferrerHosts: string[];
  isDemo?: boolean;
}

export interface Site {
  id: string;
  name: string;
  domain: string;
  timezone: string;
  privacyMode: PrivacyMode;
  retentionDays: number;
  tags: string[];
  config: SiteConfig;
  role: UserRole;
  createdAt: string;
  lastEventAt: string | null;
}

export interface PeriodTriplet {
  ip: number;
  pv: number;
  uv: number;
}

export interface SiteWithSummary extends Site {
  todayPv: number;
  todayUv: number;
  todayIps: number;
  yesterday: PeriodTriplet;
  month: PeriodTriplet;
  installed: boolean;
  totalEvents: number;
  activeVisitors: number;
  sparkline: number[];
}

export interface PortfolioMeta {
  dbSizeBytes: number;
  totalEventsAllTime: number;
  totalBotsFiltered: number;
}

export interface AnalyticsFilters {
  path?: string;
  channel?: string;
  referrer?: string;
  country?: string;
  region?: string;
  city?: string;
  device?: string;
  browser?: string;
  os?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  eventName?: string;
  visitorType?: 'new' | 'returning';
}

export interface KpiSummary {
  pv: number;
  uv: number;
  uniqueIps: number;
  sessions: number;
  bounceRate: number;
  avgDuration: number;
  avgPagesPerSession: number;
  conversions: number;
  revenue: number;
  newVisitors: number;
  returningVisitors: number;
}

export interface KpiDelta {
  pv: number | null;
  uv: number | null;
  uniqueIps: number | null;
  sessions: number | null;
  bounceRate: number | null;
  avgDuration: number | null;
  conversions: number | null;
  revenue: number | null;
}

export interface TimeSeriesPoint {
  bucket: string;
  label: string;
  pv: number;
  uv: number;
  uniqueIps: number;
  sessions: number;
  bounceRate: number;
  avgDuration: number;
  conversions: number;
  newVisitors: number;
  isFuture?: boolean;
}

export interface BreakdownItem {
  key: string;
  label: string;
  pv: number;
  uv: number;
  uniqueIps: number;
  sessions: number;
  bounceRate: number;
  avgDuration: number;
  share: number;
  uvShare?: number;
  entries?: number;
  exits?: number;
  exitRate?: number;
  extra?: Record<string, string | number | null>;
}

export interface OverviewPeriodRow {
  ip: number;
  pv: number;
  uv: number;
  sessions: number;
  bounceRate: number | null;
  avgDuration: number | null;
  newVisitors?: number;
  returningVisitors?: number;
}

export interface TodayPulseSummary {
  todayPv: number;
  todayUv: number;
  todayIps: number;
  yesterdaySameTimePv: number;
  yesterdaySameTimeUv: number;
  yesterdayFullPv: number;
  forecastTodayPv: number;
  deltaVsYesterdaySameTime: number | null;
  progressPercent: number;
  today: OverviewPeriodRow;
  yesterday: OverviewPeriodRow;
  forecast: OverviewPeriodRow;
  yesterdaySameTime: OverviewPeriodRow;
}

export interface SiteAnnotation {
  id: string;
  siteId: string;
  date: string;
  title: string;
  category: 'release' | 'campaign' | 'incident' | 'note';
  createdAt: string;
}

export interface PageDetailResponse {
  path: string;
  from: string;
  to: string;
  totals: {
    pv: number;
    uv: number;
    sessions: number;
    bounceRate: number;
    avgDuration: number;
    entries: number;
    exits: number;
  };
  series: TimeSeriesPoint[];
  topSources: BreakdownItem[];
  topRegions: BreakdownItem[];
  devices: BreakdownItem[];
  vitals: {
    lcp: number | null;
    inp: number | null;
    cls: number | null;
    ttfb: number | null;
    fcp: number | null;
  };
}

export interface StorageUsageResponse {
  totalEvents: number;
  totalBotHits: number;
  dbSizeBytes: number;
  oldestEventAt: string | null;
  newestEventAt: string | null;
  retentionDays: number;
}

export interface OverviewResponse {
  from: string;
  to: string;
  granularity: Granularity;
  totals: KpiSummary;
  previousTotals: KpiSummary | null;
  delta: KpiDelta | null;
  series: TimeSeriesPoint[];
  previousSeries: TimeSeriesPoint[] | null;
  activeVisitors: number;
  todayPulse: TodayPulseSummary;
  annotations: SiteAnnotation[];
  topPages: BreakdownItem[];
  entryPages: BreakdownItem[];
  exitPages?: BreakdownItem[];
  directories?: BreakdownItem[];
  topReferrers: BreakdownItem[];
  topSources: BreakdownItem[];
  searchEngines?: BreakdownItem[];
  aiSources?: BreakdownItem[];
  topCountries: BreakdownItem[];
  topRegions: BreakdownItem[];
  topCities?: BreakdownItem[];
  devices: BreakdownItem[];
  browsers: BreakdownItem[];
  operatingSystems: BreakdownItem[];
  goals: GoalMetricItem[];
  insights: LocalInsight[];
}

export interface LocalInsight {
  id: string;
  tone: 'positive' | 'warning' | 'neutral';
  title: string;
  detail: string;
  metric?: string;
  targetPage?: string;
}

export interface RealtimeResponse {
  activeVisitors5m: number;
  activeVisitors15m: number;
  pageviews30m: number;
  minuteBuckets: { minute: string; label: string; pv: number; uv: number }[];
  activePages: { path: string; visitors: number; pv: number }[];
  activeSources: { channel: string; referrer: string; visitors: number }[];
  activeCountries: { country: string; region: string; visitors: number }[];
  recentEvents: LiveEventItem[];
}

export interface LiveEventItem {
  id: string;
  ts: number;
  eventType: EventType;
  eventName: string | null;
  path: string;
  title: string;
  channel: string;
  referrerHost: string;
  country: string;
  region: string;
  city: string;
  device: string;
  browser: string;
  os: string;
  visitorHash: string;
}

export interface VisitSessionItem {
  sessionId: string;
  visitorHash: string;
  isNewVisitor: boolean;
  startedAt: number;
  endedAt: number;
  durationSeconds: number;
  pageviews: number;
  events: number;
  entryPath: string;
  exitPath: string;
  channel: string;
  referrerHost: string;
  utmSource: string | null;
  utmCampaign: string | null;
  country: string;
  region: string;
  city: string;
  device: string;
  browser: string;
  os: string;
  screen: string;
  maskedIp: string;
  trail: { ts: number; type: EventType; path: string; eventName: string | null }[];
}

export interface VitalMetricSummary {
  metric: 'LCP' | 'INP' | 'CLS' | 'TTFB' | 'FCP';
  p75: number | null;
  p90: number | null;
  samples: number;
  goodRate: number;
  needsImprovementRate: number;
  poorRate: number;
  rating: 'good' | 'needs-improvement' | 'poor' | 'none';
}

export interface VitalsResponse {
  summary: VitalMetricSummary[];
  byPage: {
    path: string;
    samples: number;
    lcp: number | null;
    inp: number | null;
    cls: number | null;
    ttfb: number | null;
    fcp: number | null;
  }[];
}

export interface GoalDefinition {
  id: string;
  siteId: string;
  name: string;
  type: 'pageview' | 'event';
  matchValue: string;
  createdAt: string;
}

export interface GoalMetricItem {
  id: string;
  name: string;
  type: 'pageview' | 'event';
  matchValue: string;
  conversions: number;
  uniqueConverters: number;
  conversionRate: number;
  byChannel?: Array<{ channel: string; conversions: number; share: number }>;
}

export interface FunnelStep {
  label: string;
  type: 'pageview' | 'event';
  matchValue: string;
}

export interface FunnelDefinition {
  id: string;
  siteId: string;
  name: string;
  steps: FunnelStep[];
  createdAt: string;
}

export interface FunnelResult {
  id: string;
  name: string;
  steps: {
    label: string;
    type: 'pageview' | 'event';
    matchValue: string;
    visitors: number;
    stepRate: number;
    overallRate: number;
    dropoff: number;
  }[];
  overallConversionRate: number;
}

export interface RetentionCohortRow {
  cohortDate: string;
  cohortSize: number;
  periods: { offset: number; retained: number; rate: number }[];
}

export interface JourneyTransition {
  source: string;
  target: string;
  count: number;
  share: number;
}

export interface CampaignItem {
  id: string;
  siteId: string;
  name: string;
  targetUrl: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmTerm: string;
  utmContent: string;
  fullUrl: string;
  createdAt: string;
}

export interface DirectoryRule {
  id: string;
  siteId: string;
  name: string;
  prefix: string;
  createdAt: string;
}

export interface SeoIssue {
  severity: 'critical' | 'warning' | 'pass';
  code: string;
  title: string;
  description: string;
  url: string;
}

export interface SeoPageAudit {
  url: string;
  path: string;
  statusCode: number;
  loadMs: number;
  title: string;
  titleLength: number;
  metaDescription: string;
  metaDescriptionLength: number;
  h1Count: number;
  h1Text: string;
  canonical: string;
  hasViewport: boolean;
  hasOgTitle: boolean;
  hasOgDescription: boolean;
  imagesTotal: number;
  imagesMissingAlt: number;
  internalLinks: number;
  externalLinks: number;
  wordCount: number;
  score: number;
}

export interface SeoScanRecord {
  id: string;
  siteId: string;
  targetUrl: string;
  score: number;
  pagesScanned: number;
  hasRobotsTxt: boolean;
  hasSitemapXml: boolean;
  criticalCount: number;
  warningCount: number;
  passedCount: number;
  pages: SeoPageAudit[];
  issues: SeoIssue[];
  createdAt: string;
}

export interface AiProviderSettings {
  configured: boolean;
  provider: 'openai' | 'deepseek' | 'anthropic' | 'gemini' | 'openrouter' | 'ollama' | 'custom';
  baseUrl: string;
  model: string;
  enabled: boolean;
  maskedKey: string;
  updatedAt: string | null;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  tokensUsed?: number;
  groundedRange?: { from: string; to: string };
  createdAt: string;
}

export interface ShareLink {
  id: string;
  siteId: string;
  token: string;
  title: string;
  hasPassword: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export interface ScrollDepthResponse {
  overall: Array<{ depth: 25 | 50 | 75 | 100; visitors: number; rate: number }>;
  byPage: Array<{
    path: string;
    pageviews: number;
    r25: number;
    r50: number;
    r75: number;
    r100: number;
  }>;
}

export interface AlertRule {
  id: string;
  siteId: string;
  name: string;
  metric: 'pv_drop' | 'pv_spike' | 'bounce_high' | 'downtime_zero' | 'daily_high' | 'daily_digest';
  threshold: number;
  webhookUrl: string;
  enabled: boolean;
  lastTriggeredAt: string | null;
  createdAt: string;
}

export interface ApiTokenItem {
  id: string;
  siteId: string;
  name: string;
  prefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
}

export interface BotStatsResponse {
  totalHits: number;
  aiCrawlerHits: number;
  searchCrawlerHits: number;
  otherBotHits: number;
  byBot: { botName: string; category: string; hits: number; share: number }[];
  recentHits: {
    id: string;
    ts: number;
    botName: string;
    category: string;
    path: string;
    userAgent: string;
    maskedIp: string;
  }[];
}
