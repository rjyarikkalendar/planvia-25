import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ANALYTICS_CONSENT_KEY, saveAnalyticsConsent } from '../lib/analyticsConsent';
import { setAnalyticsConsent } from '../lib/analytics';
import { beginOAuthRegistration, completeOAuthRegistration, beginTripCreation, rememberTripCreation, observeTripCreation, trackSignUp } from '../lib/funnelAnalytics';

type TestWindow = Window & { gtag?: (...args: unknown[]) => void };
const emit = vi.fn();

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); emit.mockClear();
  window.history.replaceState({}, '', '/auth');
  localStorage.setItem(ANALYTICS_CONSENT_KEY, 'all');
  setAnalyticsConsent(true);
  (window as TestWindow).gtag = emit;
  emit.mockClear();
});

describe('Consent-gated registration and trip funnel', () => {
  it('emits sign_up with email method and no account details', () => {
    trackSignUp('email');
    expect(emit.mock.calls[0]).toEqual(['event', 'sign_up', expect.objectContaining({ method: 'email', page_path: '/auth' })]);
    expect(Object.keys(emit.mock.calls[0][2]).sort()).toEqual(['method', 'page_location', 'page_path', 'page_referrer', 'page_title']);
  });
  it('does not count signup or trip events without analytics consent', () => {
    saveAnalyticsConsent('necessary');
    trackSignUp('email'); beginTripCreation(); rememberTripCreation('private'); observeTripCreation('private', 'done');
    expect(emit.mock.calls.filter(call => call[0] === 'event')).toHaveLength(0);
  });
  it('counts only a new matching OAuth account once, not an existing login', () => {
    beginOAuthRegistration('google');
    completeOAuthRegistration({ created_at: '2020-01-01', app_metadata: { provider: 'google' } });
    expect(emit).not.toHaveBeenCalled();
    beginOAuthRegistration('google');
    const user = { created_at: new Date().toISOString(), app_metadata: { provider: 'google' } };
    completeOAuthRegistration(user); completeOAuthRegistration(user);
    expect(emit.mock.calls.map(call => call[1])).toEqual(['sign_up']);
  });
  it('emits a creation start, but completion only for done and only once', () => {
    beginTripCreation(); rememberTripCreation('private-trip');
    observeTripCreation('private-trip', 'pending'); observeTripCreation('private-trip', 'streaming');
    expect(emit.mock.calls.map(call => call[1])).toEqual(['trip_creation_started']);
    window.history.replaceState({}, '', '/plan/private-trip');
    observeTripCreation('private-trip', 'done'); observeTripCreation('private-trip', 'done');
    expect(emit.mock.calls.map(call => call[1])).toEqual(['trip_creation_started', 'trip_created']);
    expect(JSON.stringify(emit.mock.calls)).not.toContain('private-trip');
  });
  it('does not count failed or previously existing plans', () => {
    rememberTripCreation('failed'); observeTripCreation('failed', 'failed'); observeTripCreation('failed', 'done');
    observeTripCreation('old-plan', 'done');
    expect(emit).not.toHaveBeenCalled();
  });
  it('clears pending completions on withdrawal, even if consent is later granted', () => {
    rememberTripCreation('withdrawn'); saveAnalyticsConsent('necessary'); saveAnalyticsConsent('all');
    setAnalyticsConsent(true); emit.mockClear(); observeTripCreation('withdrawn', 'done');
    expect(emit).not.toHaveBeenCalled();
  });
  it('excludes admin activity', () => {
    window.history.replaceState({}, '', '/admin/plans');
    trackSignUp('email'); beginTripCreation();
    expect(emit).not.toHaveBeenCalled();
  });
});