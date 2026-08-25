import { Helmet } from 'react-helmet-async';

const BASE_URL = 'https://yourplanvia.com';

interface PageHeadProps {
  title: string;
  description: string;
  /** Route path, e.g. "/about" — used for canonical and og:url (self-referencing). */
  path: string;
}

/**
 * Per-route head metadata: unique title, description, canonical and og:* tags.
 * Sitewide fallbacks live in index.html; this overrides them for JS-executing crawlers.
 */
export default function PageHead({ title, description, path }: PageHeadProps) {
  const url = `${BASE_URL}${path}`;
  return (
    <Helmet prioritizeSeoTags>
      <title>{title}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={url} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:type" content="website" />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
    </Helmet>
  );
}
