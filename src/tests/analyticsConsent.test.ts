import { describe, it, expect } from 'vitest';
import { allowsAnalytics } from '../lib/analyticsConsent';
import { analyticsPath } from '../lib/analytics';

describe('Analytics consent and private route protection', () => {
  it('does not enable analytics before consent', () => { expect(allowsAnalytics(null)).toBe(false); });
  it('does not enable analytics for necessary-only consent', () => { expect(allowsAnalytics('necessary')).toBe(false); });
  it('enables analytics only for explicit acceptance', () => { expect(allowsAnalytics('all')).toBe(true); });
  it('removes private trip IDs and query strings', () => { expect(analyticsPath('/plan/private-trip?token=secret')).toBe('/plan/:tripId'); });
  it('removes creator handles and client IDs', () => { expect(analyticsPath('/p/private-handle/private-trip?client=private')).toBe('/p/:handle/:tripId'); });
  it('does not send unknown path contents', () => { expect(analyticsPath('/someone@example.com')).toBe('/other'); });
});