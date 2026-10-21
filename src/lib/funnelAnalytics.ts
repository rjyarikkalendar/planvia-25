import { trackAnalytics } from './analytics';
import { CONSENT_EVENT, hasAnalyticsConsent } from './analyticsConsent';

type Method = 'email' | 'google' | 'apple';
const OAUTH_KEY = 'planvia:analytics:oauth';
const TRIPS_KEY = 'planvia:analytics:pending-trips';
const MAX_AGE = 24 * 60 * 60 * 1000;

window.addEventListener(CONSENT_EVENT, () => {
  if (hasAnalyticsConsent()) return;
  try { sessionStorage.removeItem(OAUTH_KEY); sessionStorage.removeItem(TRIPS_KEY); } catch { /* noop */ }
});

function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(sessionStorage.getItem(key) || 'null') ?? fallback; }
  catch { return fallback; }
}

function write(key: string, value: unknown) {
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* Analytics cannot block the product. */ }
}

export function trackSignUp(method: Method) {
  return trackAnalytics('sign_up', { method });
}

export function beginOAuthRegistration(method: 'google' | 'apple') {
  if (hasAnalyticsConsent()) write(OAUTH_KEY, { method, startedAt: Date.now() });
}

export function clearOAuthRegistration() {
  try { sessionStorage.removeItem(OAUTH_KEY); } catch { /* noop */ }
}

export function completeOAuthRegistration(user: { created_at?: string; app_metadata?: { provider?: string } }) {
  const pending = read<{ method: Method; startedAt: number } | null>(OAUTH_KEY, null);
  if (!pending) return;
  clearOAuthRegistration();
  const createdAt = Date.parse(user.created_at || '');
  // A redirect alone is not a registration: only a newly created provider account counts.
  if ((pending.method === 'google' || pending.method === 'apple') &&
      user.app_metadata?.provider === pending.method &&
      Number.isFinite(createdAt) && createdAt >= pending.startedAt && createdAt <= Date.now() &&
      Date.now() - pending.startedAt < MAX_AGE) trackSignUp(pending.method);
}

export function beginTripCreation() {
  return trackAnalytics('trip_creation_started', { method: 'ai_planner' });
}

export function rememberTripCreation(planId: string) {
  if (!hasAnalyticsConsent()) return;
  const pending = read<Record<string, number>>(TRIPS_KEY, {});
  pending[planId] = Date.now();
  write(TRIPS_KEY, pending);
}

export function observeTripCreation(planId: string, status?: string | null) {
  const pending = read<Record<string, number>>(TRIPS_KEY, {});
  if (typeof pending[planId] !== 'number') return;
  if (!hasAnalyticsConsent() || Date.now() - pending[planId] > MAX_AGE || status === 'failed') {
    delete pending[planId];
    write(TRIPS_KEY, pending);
    return;
  }
  if (status !== 'done') return;
  // Remove before emission so concurrent polling/realtime observations cannot double count.
  delete pending[planId];
  write(TRIPS_KEY, pending);
  trackAnalytics('trip_created', { method: 'ai_planner' });
}