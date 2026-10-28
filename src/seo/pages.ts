// Single source of truth for per-route head metadata.
// Used by PageHead (client) and by the build-time static-head plugin + prebuild script.
// Keep this file free of Vite/browser-only APIs so Node scripts can import it.

export const SITE_URL = 'https://goplanvia.com';
export const BRAND_LINE = 'PlanVIA: AI Group Trip Planner';
export const LOGO_URL = `${SITE_URL}/__l5e/assets-v1/7901128a-284f-49bb-9381-f415f8a16ce1/logo-default.png`;
export const CONTACT_EMAIL = 'info@yourplanvia.com';
export const OG_ENDPOINT = 'https://nuhiqahpbaqblcraazwn.supabase.co/functions/v1/og-image';
/** Bump to force social networks to re-fetch preview images. */
export const OG_VERSION = '2';

export interface PageMeta {
  title: string;
  description: string;
  ogTitle: string;
  ogSubtitle: string;
  path: string;
  noindex?: boolean;
  /** Optional preview background (e.g. plan cover). */
  image?: string;
}

export function ogImageUrl(title: string, subtitle?: string, image?: string): string {
  const p = new URLSearchParams({ title });
  if (subtitle) p.set('subtitle', subtitle);
  if (image) p.set('image', image);
  p.set('v', OG_VERSION);
  return `${OG_ENDPOINT}?${p.toString()}`;
}

export const HOME: PageMeta = {
  path: '/',
  title: BRAND_LINE,
  description: 'Plan trips with friends in minutes. AI builds a day-by-day itinerary with maps and real places for 100+ destinations. Free to start.',
  ogTitle: 'Plan trips with friends in minutes',
  ogSubtitle: 'Day-by-day itineraries with maps and real places',
};

export const PAGES = {
  home: HOME,
  plans: {
    path: '/plans',
    title: 'Ready-Made Trip Plans for Groups | PlanVIA',
    description: 'Browse ready-made trip plans for popular cities. Open one, copy it and adjust it for your group: days, places and routes are already planned.',
    ogTitle: 'Ready-made trip plans',
    ogSubtitle: 'Copy a plan and adjust it for your group',
  },
  aiPlanner: {
    path: '/ai-planner',
    title: 'AI Trip Planner for Friends | PlanVIA',
    description: 'Answer a few questions and AI builds a day-by-day itinerary for you and your friends, with real places on a map. Free to try.',
    ogTitle: 'Your group trip, planned by AI',
    ogSubtitle: 'A day-by-day itinerary in minutes',
  },
  booking: {
    path: '/booking',
    title: 'Flights, Hotels and Trains for Your Trip | PlanVIA',
    description: 'Compare prices on flights, hotels, trains, car rental and eSIM for your trip in one place. You book with trusted travel partners.',
    ogTitle: 'Book your whole trip in one place',
    ogSubtitle: 'Flights, hotels, trains, cars and eSIM',
  },
  flights: {
    path: '/services/flights',
    title: 'Compare Flights for Your Trip | PlanVIA',
    description: 'Search and compare flight prices for your group trip by dates and destination. You book with a trusted travel partner.',
    ogTitle: 'Flights for your trip',
    ogSubtitle: 'Compare prices from trusted partners',
  },
  trains: {
    path: '/services/trains',
    title: 'Train Tickets for Your Route | PlanVIA',
    description: 'Find train tickets in Europe, Asia and the Americas. Compare routes and book with trusted rail partners.',
    ogTitle: 'Train tickets for your route',
    ogSubtitle: 'Europe, Asia and the Americas',
  },
  cars: {
    path: '/services/cars',
    title: 'Car Rental for Your Road Trip | PlanVIA',
    description: 'Compare car rental prices for a road trip with friends: pick-up place, dates and car class in one search.',
    ogTitle: 'Car rental for your road trip',
    ogSubtitle: 'Compare prices in one search',
  },
  esim: {
    path: '/services/esim',
    title: 'Travel eSIM: Mobile Data Abroad | PlanVIA',
    description: 'Stay connected abroad: choose an eSIM data plan for your destination before you fly.',
    ogTitle: 'Mobile data abroad with eSIM',
    ogSubtitle: 'Pick a plan before you fly',
  },
  plus: {
    path: '/plus',
    title: 'PlanVIA Plus: Unlimited AI Trip Planning',
    description: 'Unlimited AI trip plans, an AI concierge for your trip, PDF export and offline access, for groups that travel often.',
    ogTitle: 'PlanVIA Plus',
    ogSubtitle: 'Unlimited plans, AI concierge, PDF and offline',
  },
  about: {
    path: '/about',
    title: 'About PlanVIA: AI Group Trip Planner',
    description: 'PlanVIA is an AI trip planner for travelling with friends, based in Spain. Who we are, how planning works and how to reach us.',
    ogTitle: 'About PlanVIA',
    ogSubtitle: 'An AI trip planner for travelling with friends',
  },
  legal: {
    path: '/legal',
    title: 'Terms, Privacy and Imprint | PlanVIA',
    description: 'PlanVIA legal information: terms of service, privacy policy, cookies, refunds and imprint.',
    ogTitle: 'Legal information',
    ogSubtitle: 'Terms, privacy and imprint',
  },
  releases: {
    path: '/releases',
    title: "What's New in PlanVIA | Release Notes",
    description: 'Product updates and release notes: new features, fixes and improvements in PlanVIA.',
    ogTitle: "What's new in PlanVIA",
    ogSubtitle: 'Release notes',
  },
} satisfies Record<string, PageMeta>;

export type PageKey = keyof typeof PAGES;

export const SERVICE_PAGES: Record<string, PageMeta> = {
  flights: PAGES.flights,
  trains: PAGES.trains,
  cars: PAGES.cars,
  esim: PAGES.esim,
};

/** Private/utility pages: home title + preview, noindex, own canonical path. */
export function privatePage(path: string): PageMeta {
  return { ...HOME, path, noindex: true };
}

export function releaseNotePage(date: string): PageMeta {
  return {
    path: `/releases/${date}`,
    title: `Release notes ${date} | PlanVIA`,
    description: `What changed in PlanVIA on ${date}: new features, fixes and improvements.`,
    ogTitle: `Release notes ${date}`,
    ogSubtitle: "What's new in PlanVIA",
  };
}

/** City name for a plan: location.city from the DB, otherwise read from the plan name as stored. */
export function planCity(name: string | null | undefined, city?: string | null): string {
  if (city && city.trim()) return city.trim();
  const n = (name || '').trim();
  const m = n.match(/^(?:trip|travel|journey|visit)\s+to\s+(.+)$/i);
  const base = m ? m[1] : n;
  let c = base.split(/[:–—|(]/)[0].trim();
  // Drop trailing theme words from catalog names ("Paris Romance", "Venice Waterways", "Madrid Trip Plan").
  const theme = /\s+(trip|plan|adventures?|discovery|experience|journey|historical|tour|canals?|modern|marvels?|waterways|romance|harbour|harbor|getaway|escape|highlights|explorer?|city break|weekend|days?)$/i;
  for (let i = 0; i < 4 && theme.test(c); i++) c = c.replace(theme, '').trim();
  return c || n || 'your city';
}

export function planPage(opts: {
  id: string;
  city: string;
  days?: number | null;
  places: number;
  cover?: string | null;
  isPublic: boolean;
}): PageMeta {
  const n = opts.days && opts.days > 0 ? opts.days : 1;
  const { city, places: m } = opts;
  return {
    path: `/plan/${opts.id}`,
    title: `${n} days in ${city}: trip plan | PlanVIA`,
    description: `${n}-day itinerary for ${city} with ${m} places on a map. Open it, copy it and adjust it for your group on PlanVIA.`,
    ogTitle: `${n} days in ${city}`,
    ogSubtitle: `Trip plan with ${m} places`,
    image: opts.cover || undefined,
    noindex: !opts.isPublic,
  };
}

export function planTabPage(path: string, city: string): PageMeta {
  return { ...HOME, path, title: `${city} trip | PlanVIA`, noindex: true };
}

// ---------- Static <head> rendering (used at build time) ----------

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function canonicalPath(meta: PageMeta): string {
  return meta.path;
}

export function renderHeadTags(meta: PageMeta, canonicalOverride?: string): string {
  const url = `${SITE_URL}${canonicalOverride ?? meta.path}`;
  const img = ogImageUrl(meta.ogTitle, meta.ogSubtitle, meta.image);
  const t = esc(meta.title);
  const d = esc(meta.description);
  return [
    `<title>${t}</title>`,
    `<meta data-rh="true" name="description" content="${d}" />`,
    `<link data-rh="true" rel="canonical" href="${url}" />`,
    meta.noindex ? `<meta data-rh="true" name="robots" content="noindex" />` : '',
    `<meta data-rh="true" property="og:site_name" content="${esc(BRAND_LINE)}" />`,
    `<meta data-rh="true" property="og:type" content="website" />`,
    `<meta data-rh="true" property="og:title" content="${t}" />`,
    `<meta data-rh="true" property="og:description" content="${d}" />`,
    `<meta data-rh="true" property="og:url" content="${url}" />`,
    `<meta data-rh="true" property="og:image" content="${esc(img)}" />`,
    `<meta data-rh="true" property="og:image:width" content="1200" />`,
    `<meta data-rh="true" property="og:image:height" content="630" />`,
    `<meta data-rh="true" property="og:image:alt" content="${esc(meta.ogTitle)}" />`,
    `<meta data-rh="true" name="twitter:card" content="summary_large_image" />`,
    `<meta data-rh="true" name="twitter:title" content="${t}" />`,
    `<meta data-rh="true" name="twitter:description" content="${d}" />`,
    `<meta data-rh="true" name="twitter:image" content="${esc(img)}" />`,
    `<meta data-rh="true" name="twitter:image:alt" content="${esc(meta.ogTitle)}" />`,
  ].filter(Boolean).join('\n    ');
}

/** Replace route-specific head tags in a built index.html with this route's tags. */
export function applyHeadToHtml(html: string, meta: PageMeta): string {
  const stripped = html
    .replace(/<title>[\s\S]*?<\/title>\s*/i, '')
    .replace(/<meta\s+(?:data-rh="true"\s+)?name="(?:description|robots|twitter:[^"]*)"[^>]*>\s*/gi, '')
    .replace(/<link\s+(?:data-rh="true"\s+)?rel="canonical"[^>]*>\s*/gi, '')
    .replace(/<meta\s+(?:data-rh="true"\s+)?property="og:[^"]*"[^>]*>\s*/gi, '');
  const tags = renderHeadTags(meta);
  if (/<meta\s+name="viewport"[^>]*>/i.test(stripped)) {
    return stripped.replace(/(<meta\s+name="viewport"[^>]*>)/i, (m) => `${m}\n    ${tags}`);
  }
  return stripped.replace(/<head>/i, `<head>\n    ${tags}`);
}
