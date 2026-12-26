import { createTracker } from './index';

declare global {
  interface Window {
    baize?: ReturnType<typeof createTracker>;
  }
}

(function bootstrap() {
  if (typeof document === 'undefined' || window.baize) return;
  const script =
    (document.currentScript as HTMLScriptElement | null) ||
    document.querySelector<HTMLScriptElement>('script[data-site-id]');
  if (!script) return;

  const siteId = script.getAttribute('data-site-id')?.trim();
  if (!siteId) return;

  const apiHost =
    script.getAttribute('data-api-host')?.trim() ||
    new URL(script.src, window.location.href).origin;

  const privacyMode =
    script.getAttribute('data-privacy-mode') === 'cookieless' ? 'cookieless' : 'standard';
  const consentRequired = script.getAttribute('data-consent-required') === 'true';

  const tracker = createTracker({
    siteId,
    apiHost,
    privacyMode,
    consentRequired,
  });

  window.baize = tracker;

  // Optional clean minimal consent banner if data-consent-banner="true"
  if (consentRequired && script.getAttribute('data-consent-banner') === 'true') {
    const key = `_baize_consent_${siteId}`;
    const saved = localStorage.getItem(key);
    if (saved === 'granted') {
      tracker.grantConsent();
      return;
    }
    if (saved === 'denied') return;

    const banner = document.createElement('div');
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Analytics consent');
    banner.style.cssText =
      'position:fixed;bottom:16px;right:16px;z-index:2147483647;max-width:340px;padding:14px 16px;border-radius:12px;background:#0f172a;color:#f8fafc;font:13px/1.5 system-ui,-apple-system,sans-serif;box-shadow:0 12px 32px rgba(15,23,42,.28);display:flex;flex-direction:column;gap:10px';
    banner.innerHTML =
      '<span>本网站使用自托管白泽统计以改进访问体验，不会跨站追踪个人隐私。</span>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end">' +
      '<button type="button" data-act="deny" style="padding:5px 12px;border-radius:7px;border:1px solid #334155;background:transparent;color:#cbd5e1;cursor:pointer;font-size:12px">拒绝</button>' +
      '<button type="button" data-act="allow" style="padding:5px 12px;border-radius:7px;border:0;background:#0b69ff;color:#fff;cursor:pointer;font-size:12px;font-weight:600">同意</button>' +
      '</div>';
    banner.addEventListener('click', (event) => {
      const btn = (event.target as Element).closest('button[data-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-act');
      if (act === 'allow') {
        localStorage.setItem(key, 'granted');
        tracker.grantConsent();
      } else {
        localStorage.setItem(key, 'denied');
        tracker.revokeConsent();
      }
      banner.remove();
    });
    document.body.appendChild(banner);
  }
})();
