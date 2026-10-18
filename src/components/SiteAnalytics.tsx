import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useLanguage } from '@/i18n';
import { analyticsPath, setAnalyticsConsent, trackAnalytics } from '@/lib/analytics';
import { ANALYTICS_CONSENT_KEY, CONSENT_EVENT, hasAnalyticsConsent } from '@/lib/analyticsConsent';

const controls = 'button,a[href],[role="button"],[role="tab"],[role="checkbox"],[role="switch"],select,input[type="checkbox"],input[type="radio"],input[type="range"],[data-analytics-id]';
const areas = 'main,nav,footer,section,[role="dialog"],iframe,[data-analytics-area]';

// Explicit IDs where supplied; fallback IDs use structure, never visible/user-provided text.
function elementId(element: Element) {
  const explicit = element.getAttribute('data-analytics-id') || element.getAttribute('data-analytics-area');
  if (explicit && /^[a-z0-9_.-]{1,80}$/i.test(explicit)) return explicit;
  const tag = element.tagName.toLowerCase();
  if (tag === 'a') {
    try {
      const href = new URL(element.getAttribute('href') || '', window.location.origin);
      if (href.origin === window.location.origin) return `link:${analyticsPath(href.pathname)}`;
      if (href.protocol === 'https:' || href.protocol === 'http:') return 'link:external';
      return 'link:contact';
    } catch { return 'link:other'; }
  }
  const region = element.closest('nav,footer,main,[role="dialog"]') || document.body;
  const regionName = region.getAttribute('role') === 'dialog' ? 'dialog' : region.tagName.toLowerCase();
  const candidates = [...region.querySelectorAll(`${controls},${areas}`)];
  return `${regionName}.${element.getAttribute('role') || tag}.${candidates.indexOf(element)}`;
}

export default function SiteAnalytics() {
  const { pathname } = useLocation();
  const { language } = useLanguage();

  useEffect(() => {
    if (pathname.startsWith('/admin')) { setAnalyticsConsent(false); return; }
    let cleanup = () => {};
    const begin = () => {
      cleanup();
      const granted = hasAnalyticsConsent();
      setAnalyticsConsent(granted);
      if (!granted) return;
      trackAnalytics('page_view', { language });
      const seen = new Set<string>();
      const observed = new WeakSet<Element>();
      const observer = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.5) continue;
          const element = entry.target;
          const id = elementId(element);
          const event = element.matches(controls) ? 'control_view' : 'area_view';
          const key = `${event}:${id}`;
          if (!seen.has(key)) {
            seen.add(key);
            trackAnalytics(event, { element_id: id, language });
          }
          observer.unobserve(element);
        }
      }, { threshold: 0.5 });
      const scan = () => {
        document.querySelectorAll(`${controls},${areas}`).forEach(element => {
          if (!observed.has(element) && !element.closest('[data-analytics-ignore]')) {
            observed.add(element);
            observer.observe(element);
          }
        });
      };
      scan();
      let frame = 0;
      const mutation = new MutationObserver(() => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(scan);
      });
      mutation.observe(document.body, { childList: true, subtree: true });
      const interaction = (event: Event) => {
        if (!(event.target instanceof Element)) return;
        const element = event.target.closest(controls);
        if (!element || element.closest('[data-analytics-ignore]') || element.matches(':disabled,[aria-disabled="true"]')) return;
        trackAnalytics(event.type === 'click' ? 'ui_click' : 'control_change', { element_id: elementId(element), language });
      };
      document.addEventListener('click', interaction, true);
      document.addEventListener('change', interaction, true);
      cleanup = () => {
        observer.disconnect(); mutation.disconnect(); cancelAnimationFrame(frame);
        document.removeEventListener('click', interaction, true);
        document.removeEventListener('change', interaction, true);
      };
    };
    const storage = (event: StorageEvent) => { if (event.key === ANALYTICS_CONSENT_KEY) begin(); };
    // React StrictMode's disposable effect must not double-count a page visit.
    const timer = window.setTimeout(begin, 0);
    window.addEventListener(CONSENT_EVENT, begin);
    window.addEventListener('storage', storage);
    return () => { window.clearTimeout(timer); cleanup(); window.removeEventListener(CONSENT_EVENT, begin); window.removeEventListener('storage', storage); };
  }, [pathname, language]);
  return null;
}