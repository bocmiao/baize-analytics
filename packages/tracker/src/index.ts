/**
 * Baize Analytics Browser Tracker (MIT License)
 * Lightweight, privacy-first web analytics collector with SPA, Web Vitals,
 * outbound/download/404 auto-detection, and optional consent management.
 */

export interface TrackerConfig {
  siteId: string;
  apiHost: string;
  privacyMode?: 'standard' | 'cookieless';
  consentRequired?: boolean;
  trackVitals?: boolean;
  trackOutbound?: boolean;
  trackDownloads?: boolean;
  trackScroll?: boolean;
  allowLocalhost?: boolean;
  downloadExtensions?: string[];
  beforeSend?: (event: TrackerPayloadEvent) => TrackerPayloadEvent | null;
}

export interface TrackerPayloadEvent {
  event_id: string;
  page_id: string;
  ts: number;
  type: 'pageview' | 'event' | 'heartbeat' | 'vitals' | 'revenue' | 'identify';
  visitor_id: string | null;
  url: string;
  path: string;
  referrer: string;
  title: string;
  screen: string;
  language: string;
  event_name?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  visible_ms?: number;
  vital_name?: string;
  vital_value?: number;
  revenue?: number;
  currency?: string;
  order_id?: string;
  user_id?: string;
  props?: Record<string, string | number | boolean>;
}

const DEFAULT_DOWNLOAD_EXTS = [
  'pdf', 'zip', 'tar', 'gz', '7z', 'rar', 'dmg', 'exe', 'msi', 'apk',
  'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'csv', 'mp4', 'mp3',
];

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function sanitizeProps(
  input?: Record<string, unknown>,
): Record<string, string | number | boolean> | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const out: Record<string, string | number | boolean> = {};
  let count = 0;
  for (const [key, value] of Object.entries(input)) {
    if (count >= 20) break;
    if (!key || key.length > 64) continue;
    if (typeof value === 'boolean') {
      out[key] = value;
      count++;
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      out[key] = value;
      count++;
    } else if (typeof value === 'string') {
      out[key] = value.slice(0, 512);
      count++;
    }
  }
  return count > 0 ? out : undefined;
}

export function createTracker(userConfig: TrackerConfig) {
  const config: Required<
    Pick<
      TrackerConfig,
      'siteId' | 'apiHost' | 'privacyMode' | 'consentRequired' | 'trackVitals' | 'trackOutbound' | 'trackDownloads' | 'trackScroll' | 'allowLocalhost'
    >
  > & { downloadExtensions: string[]; beforeSend?: TrackerConfig['beforeSend'] } = {
    siteId: userConfig.siteId,
    apiHost: userConfig.apiHost.replace(/\/$/, ''),
    privacyMode: userConfig.privacyMode ?? 'standard',
    consentRequired: userConfig.consentRequired ?? false,
    trackVitals: userConfig.trackVitals ?? true,
    trackOutbound: userConfig.trackOutbound ?? true,
    trackDownloads: userConfig.trackDownloads ?? true,
    trackScroll: userConfig.trackScroll ?? true,
    allowLocalhost: userConfig.allowLocalhost ?? true,
    downloadExtensions: userConfig.downloadExtensions ?? DEFAULT_DOWNLOAD_EXTS,
    beforeSend: userConfig.beforeSend,
  };

  let consentGranted = !config.consentRequired;
  let destroyed = false;
  let pageId = '';
  let lastUrl = '';
  let lastRouteKey = '';
  let lastActivityTs = Date.now();
  let visibleStart = typeof document !== 'undefined' && document.visibilityState === 'hidden' ? 0 : Date.now();
  let accumulatedVisibleMs = 0;
  let scrollDepths = new Set<number>();
  let queue: TrackerPayloadEvent[] = [];
  const retriedIds = new Set<string>();
  let routeTimer: ReturnType<typeof setTimeout> | undefined;
  const cleanups: (() => void)[] = [];

  function detectBotSignal(): string | undefined {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return undefined;
    if (navigator.webdriver === true) return 'webdriver';
    const w = window as unknown as Record<string, unknown>;
    if (
      w._phantom ||
      w.__nightmare ||
      w.callPhantom ||
      w.__playwright ||
      w.__pwInitScripts ||
      w.domAutomation ||
      w.domAutomationController
    ) {
      return 'automation_global';
    }
    if (/HeadlessChrome|PhantomJS/i.test(navigator.userAgent || '')) return 'headless_ua';
    if (window.screen?.width === 800 && window.screen?.height === 600 && /Linux|X11/i.test(navigator.userAgent || '')) {
      return 'headless_800x600';
    }
    return undefined;
  }

  const botSignal = detectBotSignal();

  const isDisabled = () =>
    destroyed ||
    !consentGranted ||
    (typeof navigator !== 'undefined' && navigator.doNotTrack === '1');

  function computeRouteKey(href: string): string {
    try {
      const u = new URL(href);
      let p = u.pathname || '/';
      if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
      u.searchParams.delete('gclid');
      u.searchParams.delete('fbclid');
      const qs = u.searchParams.toString();
      const spaHash = u.hash && u.hash.startsWith('#/') ? u.hash : '';
      return `${p}${qs ? `?${qs}` : ''}${spaHash}`;
    } catch {
      return href;
    }
  }

  function getVisitorId(): string | null {
    if (config.privacyMode === 'cookieless') return null;
    try {
      const key = `_baize_vid_${config.siteId}`;
      const existing = localStorage.getItem(key);
      if (existing && existing.length >= 16) return existing;
      const fresh = generateId();
      localStorage.setItem(key, fresh);
      return fresh;
    } catch {
      return null;
    }
  }

  function buildEvent(
    type: TrackerPayloadEvent['type'],
    extra: Partial<TrackerPayloadEvent> = {},
  ): TrackerPayloadEvent {
    const loc = new URL(window.location.href);
    const utm: Partial<TrackerPayloadEvent> = {};
    const utmSource = loc.searchParams.get('utm_source');
    const utmMedium = loc.searchParams.get('utm_medium');
    const utmCampaign = loc.searchParams.get('utm_campaign');
    const utmTerm = loc.searchParams.get('utm_term');
    const utmContent = loc.searchParams.get('utm_content');
    if (utmSource) utm.utm_source = utmSource.slice(0, 128);
    if (utmMedium) utm.utm_medium = utmMedium.slice(0, 128);
    if (utmCampaign) utm.utm_campaign = utmCampaign.slice(0, 128);
    if (utmTerm) utm.utm_term = utmTerm.slice(0, 128);
    if (utmContent) utm.utm_content = utmContent.slice(0, 128);

    // Strip ad click IDs for privacy
    loc.searchParams.delete('gclid');
    loc.searchParams.delete('fbclid');

    return {
      event_id: generateId(),
      page_id: pageId || (pageId = generateId()),
      ts: Date.now(),
      type,
      visitor_id: getVisitorId(),
      url: loc.href.slice(0, 2048),
      path: loc.pathname.slice(0, 1024),
      referrer: (document.referrer || '').slice(0, 2048),
      title: (document.title || '').slice(0, 256),
      screen: `${window.screen.width}x${window.screen.height}`,
      language: navigator.language || '',
      ...utm,
      ...extra,
    };
  }

  function enqueue(type: TrackerPayloadEvent['type'], extra: Partial<TrackerPayloadEvent> = {}) {
    if (isDisabled()) return;
    try {
      if (localStorage.getItem('_baize_ignore') === '1' || localStorage.getItem(`_baize_ignore_${config.siteId}`) === '1') {
        return;
      }
    } catch {}
    let payload = buildEvent(type, extra);
    if (config.beforeSend) {
      try {
        const next = config.beforeSend(payload);
        if (!next) return;
        payload = next;
      } catch {
        return;
      }
    }
    if (queue.length >= 200) queue.shift();
    queue.push(payload);
    if (queue.length >= 8) void flush();
  }

  async function flush(useBeacon = false) {
    if (!queue.length) return;
    const batch = queue.splice(0, 40);
    const body = JSON.stringify({
      protocol_version: 2,
      site_id: config.siteId,
      sdk: 'baize-tracker/2.1.0',
      sent_at: Date.now(),
      ...(botSignal ? { bot_signal: botSignal } : {}),
      events: batch,
    });
    const endpoint = `${config.apiHost}/api/collect`;

    if (useBeacon && typeof navigator.sendBeacon === 'function') {
      const ok = navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain;charset=UTF-8' }));
      if (ok) return;
    }

    const requeueOnce = () => {
      if (useBeacon || destroyed) return;
      const retryable = batch.filter((ev) => !retriedIds.has(ev.event_id));
      if (!retryable.length) return;
      for (const ev of retryable) retriedIds.add(ev.event_id);
      queue = [...retryable, ...queue].slice(0, 200);
    };

    try {
      // Use CORS-safelisted text/plain so browsers send POST in 1 RTT with ZERO OPTIONS preflight
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body,
        keepalive: true,
        credentials: 'omit',
      });
      if (!res.ok && (res.status >= 500 || res.status === 429)) {
        requeueOnce();
      }
    } catch {
      requeueOnce();
    }
  }

  function sendHeartbeat() {
    const now = Date.now();
    const isIdle = now - lastActivityTs > 60_000;
    if (visibleStart > 0) {
      if (!isIdle) {
        accumulatedVisibleMs += Math.min(now - visibleStart, 60_000);
      }
      visibleStart = document.visibilityState === 'hidden' || isIdle ? 0 : now;
    }
    if (accumulatedVisibleMs >= 1000 && pageId && lastUrl) {
      enqueue('heartbeat', {
        url: lastUrl,
        path: new URL(lastUrl).pathname,
        visible_ms: Math.min(accumulatedVisibleMs, 300_000),
      });
    }
    accumulatedVisibleMs = 0;
  }

  function trackPageview() {
    if (isDisabled()) return;
    try {
      if (localStorage.getItem('_baize_ignore') === '1' || localStorage.getItem(`_baize_ignore_${config.siteId}`) === '1') {
        return;
      }
    } catch {}
    const currentUrl = window.location.href;
    const currentKey = computeRouteKey(currentUrl);
    if (currentKey === lastRouteKey) return;
    if (lastUrl) sendHeartbeat();
    lastUrl = currentUrl;
    lastRouteKey = currentKey;
    lastActivityTs = Date.now();
    pageId = generateId();
    scrollDepths = new Set();
    accumulatedVisibleMs = 0;
    visibleStart = document.visibilityState === 'hidden' ? 0 : Date.now();

    const is404 =
      document.body?.hasAttribute('data-baize-404') ||
      /\b404\b|not found|页面不存在/i.test(document.title);
    enqueue('pageview', is404 ? { props: { status: 404 } } : {});
    // Flush pageviews immediately so short bounce visits never lose their pageview
    void flush();
  }

  function listen(target: EventTarget, event: string, handler: EventListener) {
    target.addEventListener(event, handler, { passive: true });
    cleanups.push(() => target.removeEventListener(event, handler));
  }

  function schedulePageview() {
    clearTimeout(routeTimer);
    routeTimer = setTimeout(trackPageview, 80);
  }

  function setupObservers() {
    // SPA navigation support
    for (const method of ['pushState', 'replaceState'] as const) {
      const original = history[method];
      const wrapped = function (this: History, ...args: Parameters<History[typeof method]>) {
        original.apply(this, args);
        schedulePageview();
      };
      history[method] = wrapped;
      cleanups.push(() => {
        if (history[method] === wrapped) history[method] = original;
      });
    }
    listen(window, 'popstate', schedulePageview);
    listen(window, 'hashchange', () => {
      if (window.location.hash.startsWith('#/')) schedulePageview();
    });

    const markActive = () => {
      const now = Date.now();
      lastActivityTs = now;
      if (visibleStart === 0 && document.visibilityState !== 'hidden') {
        visibleStart = now;
      }
    };
    listen(window, 'pointerdown', markActive);
    listen(window, 'keydown', markActive);
    listen(window, 'touchstart', markActive);

    // Visibility & unload heartbeat
    listen(document, 'visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        sendHeartbeat();
        visibleStart = 0;
        void flush(true);
      } else {
        lastActivityTs = Date.now();
        visibleStart = Date.now();
      }
    });
    listen(window, 'pagehide', () => {
      sendHeartbeat();
      void flush(true);
    });

    // Scroll depth milestones
    if (config.trackScroll) {
      let scrollCooldown = false;
      listen(window, 'scroll', () => {
        lastActivityTs = Date.now();
        if (visibleStart === 0 && document.visibilityState !== 'hidden') visibleStart = Date.now();
        if (scrollCooldown || isDisabled()) return;
        scrollCooldown = true;
        setTimeout(() => {
          scrollCooldown = false;
          const totalHeight = Math.max(document.documentElement.scrollHeight, window.innerHeight);
          const percent = ((window.scrollY + window.innerHeight) / totalHeight) * 100;
          for (const milestone of [25, 50, 75, 100]) {
            if (percent >= milestone && !scrollDepths.has(milestone)) {
              scrollDepths.add(milestone);
              enqueue('event', { event_name: 'scroll', props: { depth: milestone } });
            }
          }
        }, 250);
      });
    }

    // Declarative events, outbound links & file downloads
    listen(document, 'click', (e) => {
      if (isDisabled()) return;
    try {
      if (localStorage.getItem('_baize_ignore') === '1' || localStorage.getItem(`_baize_ignore_${config.siteId}`) === '1') {
        return;
      }
    } catch {}
      const target = e.target instanceof Element ? e.target : null;
      if (!target || target.closest('[data-baize-ignore]')) return;

      const customEl = target.closest('[data-baize-event]');
      if (customEl) {
        const name = customEl.getAttribute('data-baize-event');
        if (name) enqueue('event', { event_name: name });
      }

      const link = target.closest('a[href]');
      if (!link) return;
      try {
        const href = new URL((link as HTMLAnchorElement).href, window.location.href);
        if (href.protocol !== 'http:' && href.protocol !== 'https:') return;
        const cleanHref = `${href.origin}${href.pathname}`;
        const ext = href.pathname.split('.').pop()?.toLowerCase() ?? '';
        const isDownload = link.hasAttribute('download') || config.downloadExtensions.includes(ext);

        if (config.trackDownloads && isDownload) {
          enqueue('event', {
            event_name: 'download',
            props: { url: cleanHref, file: href.pathname.split('/').pop() || cleanHref },
          });
          void flush(true);
        } else if (config.trackOutbound && href.hostname !== window.location.hostname) {
          enqueue('event', {
            event_name: 'outbound',
            props: { url: cleanHref, host: href.hostname },
          });
          void flush(true);
        }
      } catch {
        // Ignore malformed href
      }
    });

    // Lightweight Core Web Vitals via native PerformanceObserver
    if (config.trackVitals && typeof PerformanceObserver !== 'undefined') {
      try {
        const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
        if (nav && nav.responseStart > 0) {
          enqueue('vitals', { vital_name: 'TTFB', vital_value: Math.round(nav.responseStart) });
        }

        let clsValue = 0;
        const observe = (type: string, cb: (entries: PerformanceEntryList) => void) => {
          try {
            const po = new PerformanceObserver((list) => cb(list.getEntries()));
            po.observe({ type, buffered: true } as PerformanceObserverInit);
            cleanups.push(() => po.disconnect());
          } catch {
            // Browser does not support this entry type
          }
        };

        observe('paint', (entries) => {
          for (const entry of entries) {
            if (entry.name === 'first-contentful-paint') {
              enqueue('vitals', { vital_name: 'FCP', vital_value: Math.round(entry.startTime) });
            }
          }
        });
        observe('largest-contentful-paint', (entries) => {
          const last = entries[entries.length - 1];
          if (last) {
            enqueue('vitals', { vital_name: 'LCP', vital_value: Math.round(last.startTime) });
          }
        });
        observe('layout-shift', (entries) => {
          for (const entry of entries as Array<PerformanceEntry & { hadRecentInput?: boolean; value?: number }>) {
            if (!entry.hadRecentInput && typeof entry.value === 'number') {
              clsValue += entry.value;
            }
          }
        });
        listen(window, 'pagehide', () => {
          if (clsValue > 0) {
            enqueue('vitals', { vital_name: 'CLS', vital_value: Number(clsValue.toFixed(4)) });
          }
        });
      } catch {
        // Skip vitals if unsupported
      }
    }

    const flushTimer = setInterval(() => void flush(), 2500);
    const heartbeatTimer = setInterval(sendHeartbeat, 15_000);
    cleanups.push(() => {
      clearInterval(flushTimer);
      clearInterval(heartbeatTimer);
    });
  }

  // Record initial pageview immediately (51.LA parity: no preflight RTT blocking initial PV)
  if (consentGranted) {
    trackPageview();
  }
  setupObservers();

  // Synchronize remote site config in background (session-cached & deferred so initial PV never contends)
  const applyRemoteConfig = (remote: {
    privacyMode?: 'standard' | 'cookieless';
    consentRequired?: boolean;
    vitalsEnabled?: boolean;
  }) => {
    if (remote.privacyMode) config.privacyMode = remote.privacyMode;
    if (typeof remote.consentRequired === 'boolean') {
      config.consentRequired = config.consentRequired || remote.consentRequired;
      if (config.consentRequired && !userConfig.consentRequired) {
        consentGranted = false;
      }
    }
    if (typeof remote.vitalsEnabled === 'boolean') config.trackVitals = remote.vitalsEnabled;
  };

  const cfgCacheKey = `_baize_cfg_${config.siteId}`;
  let cachedCfgRaw: string | null = null;
  try {
    cachedCfgRaw = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(cfgCacheKey) : null;
  } catch {}

  const ready = cachedCfgRaw
    ? Promise.resolve()
        .then(() => applyRemoteConfig(JSON.parse(cachedCfgRaw!) as Record<string, never>))
        .catch(() => {})
    : new Promise<void>((resolveReady) => {
        const timer = setTimeout(() => {
          fetch(`${config.apiHost}/api/tracker/config/${encodeURIComponent(config.siteId)}`, {
            credentials: 'omit',
          })
            .then(async (res) => {
              if (!res.ok) return;
              const remote = (await res.json()) as {
                privacyMode?: 'standard' | 'cookieless';
                consentRequired?: boolean;
                vitalsEnabled?: boolean;
              };
              applyRemoteConfig(remote);
              try {
                sessionStorage.setItem(cfgCacheKey, JSON.stringify(remote));
              } catch {}
            })
            .catch(() => {})
            .finally(() => {
              if (consentGranted && !lastRouteKey) trackPageview();
              resolveReady();
            });
        }, userConfig.consentRequired ? 0 : 1200);
        cleanups.push(() => clearTimeout(timer));
      });

  return {
    ready,
    track(eventName: string, props?: Record<string, unknown>) {
      if (!eventName) return;
      enqueue('event', { event_name: eventName.slice(0, 128), props: sanitizeProps(props) });
    },
    identify(userId: string) {
      if (!userId || config.privacyMode === 'cookieless') return;
      enqueue('identify', { user_id: userId.slice(0, 256) });
    },
    trackRevenue(amount: number, currency = 'CNY', orderId?: string) {
      if (!Number.isFinite(amount)) return;
      enqueue('revenue', {
        revenue: amount,
        currency: currency.toUpperCase().slice(0, 8),
        order_id: orderId?.slice(0, 128),
      });
    },
    grantConsent() {
      consentGranted = true;
      trackPageview();
    },
    revokeConsent() {
      consentGranted = false;
      queue = [];
      try {
        localStorage.removeItem(`_baize_vid_${config.siteId}`);
      } catch {}
    },
    flush,
    destroy() {
      sendHeartbeat();
      void flush(true);
      destroyed = true;
      clearTimeout(routeTimer);
      for (const stop of cleanups) stop();
    },
  };
}
