import { describe, expect, it } from 'vitest';
import { canSubmitAuth } from '../lib/authConsent';

describe('Registration consent', () => {
  it('blocks registration without Terms and Privacy Policy consent', () => {
    expect(canSubmitAuth(true, false, false)).toBe(false);
  });
  it('allows registration after consent', () => {
    expect(canSubmitAuth(true, true, false)).toBe(true);
  });
  it('does not require new consent for sign-in', () => {
    expect(canSubmitAuth(false, false, false)).toBe(true);
  });
  it('blocks repeated submissions during loading', () => {
    expect(canSubmitAuth(true, true, true)).toBe(false);
  });
});