import { Helmet } from 'react-helmet-async';

const BASE_URL = 'https://yourplanvia.com';
const OG_ENDPOINT = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID || 'nuhiqahpbaqblcraazwn'}.supabase.co/functions/v1/og-image`;

export function ogImageUrl(title: string, subtitle?: string) {
  const p = new URLSearchParams({ title });
  if (subtitle) p.set('subtitle', subtitle);
  return `${OG_ENDPOINT}?${p.toString()}`;
}

interface PageHeadProps {
  title: string;
  description: string;
  /** Route path, e.g. "/about" — used for canonical and og:url (self-referencing). */
  path: string;
  /** Explicit preview image; defaults to a dynamically generated one. */
  image?: string;
  /** Headline rendered in the generated preview (defaults to title without " — planvia"). */
  ogTitle?: string;
  type?: 'website' | 'article';
  /** Schema.org JSON-LD objects for this page. */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
  noindex?: boolean;
}

/**
 * Per-route head metadata: title, description, canonical, og:* (with unique image) and JSON-LD.
 * Sitewide fallbacks live in index.html.
 */
export default function PageHead({ title, description, path, image, ogTitle, type = 'website', jsonLd, noindex }: PageHeadProps) {
  const url = `${BASE_URL}${path}`;
  const img = image || ogImageUrl(ogTitle || title.replace(/\s+—\s+planvia$/, ''), description);
  const ld = jsonLd ? (Array.isArray(jsonLd) ? jsonLd : [jsonLd]) : [];
  return (
    <Helmet prioritizeSeoTags>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={url} />
      {noindex && <meta name="robots" content="noindex" />}
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:type" content={type} />
      <meta property="og:image" content={img} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={img} />
      {ld.map((o, i) => (
        <script key={i} type="application/ld+json">{JSON.stringify(o)}</script>
      ))}
    </Helmet>
  );
}
