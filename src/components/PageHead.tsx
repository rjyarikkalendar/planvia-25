import { Helmet } from 'react-helmet-async';
import { BRAND_LINE, SITE_URL, ogImageUrl as buildOgImageUrl, type PageMeta } from '@/seo/pages';

export function ogImageUrl(title: string, subtitle?: string, image?: string) {
  return buildOgImageUrl(title, subtitle, image);
}

interface PageHeadProps {
  /** Metadata from src/seo/pages.ts (single source of truth). */
  meta: PageMeta;
  /** Canonical path override (e.g. /subscription → /plus). */
  canonical?: string;
  type?: 'website' | 'article';
  /** Schema.org JSON-LD objects for this page. */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

/**
 * Per-route head metadata. Copy lives in src/seo/pages.ts; the same data is baked into
 * static HTML at build time for link-preview bots that don't run JavaScript.
 */
export default function PageHead({ meta, canonical, type = 'website', jsonLd }: PageHeadProps) {
  const url = `${SITE_URL}${canonical ?? meta.path}`;
  const img = buildOgImageUrl(meta.ogTitle, meta.ogSubtitle, meta.image);
  const ld = jsonLd ? (Array.isArray(jsonLd) ? jsonLd : [jsonLd]) : [];
  return (
    <Helmet prioritizeSeoTags>
      <title>{meta.title}</title>
      <meta name="description" content={meta.description} />
      <link rel="canonical" href={url} />
      {meta.noindex && <meta name="robots" content="noindex" />}
      <meta property="og:site_name" content={BRAND_LINE} />
      <meta property="og:title" content={meta.title} />
      <meta property="og:description" content={meta.description} />
      <meta property="og:url" content={url} />
      <meta property="og:type" content={type} />
      <meta property="og:image" content={img} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={meta.ogTitle} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={meta.title} />
      <meta name="twitter:description" content={meta.description} />
      <meta name="twitter:image" content={img} />
      <meta name="twitter:image:alt" content={meta.ogTitle} />
      {ld.map((o, i) => (
        <script key={i} type="application/ld+json">{JSON.stringify(o)}</script>
      ))}
    </Helmet>
  );
}
