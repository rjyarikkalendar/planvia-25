import { describe, it, expect } from 'vitest';
import { PAGES, applyHeadToHtml, planCity, planPage, privatePage, ogImageUrl, BRAND_LINE } from './pages';

describe('page metadata', () => {
  it('home title is the brand line', () => {
    expect(PAGES.home.title).toBe('PlanVIA: AI Group Trip Planner');
  });

  it('plan pages use the days/city/places template and only public plans are indexed', () => {
    const p = planPage({ id: 'x', city: 'Barcelona', days: 8, places: 29, isPublic: false });
    expect(p.title).toBe('8 days in Barcelona: trip plan | PlanVIA');
    expect(p.ogSubtitle).toBe('Trip plan with 29 places');
    expect(p.noindex).toBe(true);
    expect(planPage({ id: 'x', city: 'Rome', days: 3, places: 5, isPublic: true }).noindex).toBe(false);
  });

  it('city falls back to the plan name as stored', () => {
    expect(planCity('Trip to Barcelona')).toBe('Barcelona');
    expect(planCity('Anything', 'Lisbon')).toBe('Lisbon');
  });

  it('private pages are noindex', () => {
    expect(privatePage('/auth').noindex).toBe(true);
  });

  it('preview image URLs carry v=2', () => {
    expect(new URL(ogImageUrl('a')).searchParams.get('v')).toBe('2');
  });

  it('static head replaces existing tags with route tags on goplanvia.com', () => {
    const html = '<html><head><meta name="viewport" content="x"><title>Old</title><meta property="og:title" content="Old"></head></html>';
    const out = applyHeadToHtml(html, PAGES.plans);
    expect(out).toContain('<title>Ready-Made Trip Plans for Groups | PlanVIA</title>');
    expect(out).toContain('href="https://goplanvia.com/plans"');
    expect(out).toContain(`content="${BRAND_LINE}"`);
    expect(out).not.toContain('content="Old"');
  });
});
