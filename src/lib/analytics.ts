import { hasAnalyticsConsent } from './analyticsConsent';

const measurementId = import.meta.env.VITE_LOVABLE_CONNECTOR_GOOGLE_ANALYTICS_API_KEY;
type AnalyticsWindow = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
const analyticsWindow = window as AnalyticsWindow;
let allowed = false;
let initialized = false;
const staticRoutes = new Set(['/', '/plans', '/ai-planner', '/auth', '/verify', '/profile', '/plus', '/subscription', '/about', '/legal', '/releases', '/booking', '/route', '/unsubscribe']);

// Never send trip IDs, handles, tokens, query strings or arbitrary URL segments.
export function analyticsPath(path: string): string {
  const pathname = path.split(/[?#]/)[0];
  if (staticRoutes.has(pathname)) return pathname;
  if (/^\/(plan|route|concierge|wallet)\/[^/]+\/?$/.test(pathname)) return `/${pathname.split('/')[1]}/:tripId`;
  if (/^\/services\/(flights|trains|hotels|cars|esim)$/.test(pathname)) return pathname;
  if (/^\/legal\/(terms|privacy|cookies|refund|imprint)$/.test(pathname)) return pathname;
  if (/^\/payment\/(success|failure|abandoned)$/.test(pathname)) return pathname;
  if (pathname.startsWith('/releases/')) return '/releases/:date';
  if (pathname.startsWith('/p/')) return '/p/:handle/:tripId';
  return '/other';
}

export function setAnalyticsConsent(consent: boolean) {
  allowed = consent;
  if (!/^G-[A-Z0-9]+$/.test(measurementId || '')) return;
  (window as unknown as Record<string, unknown>)[`ga-disable-${measurementId}`] = !consent;
  if (!consent) {
    analyticsWindow.gtag?.('consent', 'update', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    for (const cookie of document.cookie.split(';')) {
      const name = cookie.trim().split('=')[0];
      if (!/^_ga(?:_|$)/.test(name)) continue;
      const domains = window.location.hostname.split('.');
      document.cookie = `${name}=; Max-Age=0; path=/`;
      for (let i = 0; i < domains.length - 1; i++) document.cookie = `${name}=; Max-Age=0; path=/; domain=.${domains.slice(i).join('.')}`;
    }
    return;
  }
  if (!initialized) {
    initialized = true;
    analyticsWindow.dataLayer = analyticsWindow.dataLayer || [];
    analyticsWindow.gtag = function () { analyticsWindow.dataLayer?.push(arguments); };
    analyticsWindow.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    analyticsWindow.gtag('set', 'developer_id.dZjgwMW', true);
    analyticsWindow.gtag('js', new Date());
    analyticsWindow.gtag('config', measurementId, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      // Disable automatic collection of titles, full URLs, search text and forms.
      page_location: `${window.location.origin}${analyticsPath(window.location.pathname)}`,
      page_title: analyticsPath(window.location.pathname),
      page_referrer: safeReferrer(),
    });
    const script = document.createElement('script');
    script.id = 'planvia-ga4';
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
    document.head.appendChild(script);
  } else {
    analyticsWindow.gtag?.('consent', 'update', { analytics_storage: 'granted' });
  }
}

function safeReferrer() {
  try { return document.referrer ? new URL(document.referrer).origin : ''; } catch { return ''; }
}

export function trackAnalytics(event: string, properties: Record<string, string | number> = {}) {
  if (!allowed || !hasAnalyticsConsent() || window.location.pathname.startsWith('/admin') || !analyticsWindow.gtag) return false;
  const page = analyticsPath(window.location.pathname);
  analyticsWindow.gtag?.('event', event, {
    ...properties, page_path: page, page_location: `${window.location.origin}${page}`,
    page_title: page, page_referrer: safeReferrer(),
  });
  return true;
}