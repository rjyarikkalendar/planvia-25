export const ANALYTICS_CONSENT_KEY = 'planvia_analytics_consent_v2';
export const CONSENT_EVENT = 'planvia:analytics-consent';
export const OPEN_CONSENT_EVENT = 'planvia:open-cookie-settings';
export const allowsAnalytics = (value: string | null) => value === 'all';

export function hasAnalyticsConsent() {
  try { return allowsAnalytics(localStorage.getItem(ANALYTICS_CONSENT_KEY)); }
  catch { return false; }
}

export function saveAnalyticsConsent(value: 'all' | 'necessary') {
  try { localStorage.setItem(ANALYTICS_CONSENT_KEY, value); } catch { /* memory-only consent */ }
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: value }));
}

export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_CONSENT_EVENT));
}