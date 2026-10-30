import { SITE_URL, type PageMeta } from './pages';
export interface BlogArticle {
  id: number; slug: string; previous_slugs: string[]; title: string;
  meta_description: string | null; hero_image_url: string | null; language_code: string | null;
  content_html: string | null; json_ld: unknown; faq_json_ld: unknown;
  article_created_at: string | null; article_updated_at: string | null;
}
export const BLOG_META: PageMeta = { path: '/blog', title: 'Travel Alerts & Guides | PlanVIA', description: 'Travel alerts, destination guides and ideas for your next trip with friends from PlanVIA.', ogTitle: 'Travel alerts & guides', ogSubtitle: 'PlanVIA travel journal' };
export const articleUrl = (article: Pick<BlogArticle, 'slug'>) => `${SITE_URL}/blog/${encodeURIComponent(article.slug)}`;
export const articleMeta = (article: BlogArticle): PageMeta => ({ path: `/blog/${encodeURIComponent(article.slug)}`, title: `${article.title} | PlanVIA`, description: article.meta_description ?? '', ogTitle: article.title, ogSubtitle: article.meta_description ?? '', image: article.hero_image_url ?? undefined });
export const serializeSchema = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');
export function articleSchema(data: unknown, url: string): unknown {
  if (Array.isArray(data)) return data.map(value => articleSchema(value, url));
  if (!data || typeof data !== 'object') return data;
  const node = data as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) out[key] = ['author', 'publisher'].includes(key) ? value : articleSchema(value, url);
  const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
  if (types.some(t => typeof t === 'string' && /(?:Article|BlogPosting|NewsArticle)$/.test(t))) {
    out.url = url;
    out.mainEntityOfPage = typeof out.mainEntityOfPage === 'object' && out.mainEntityOfPage ? { ...(out.mainEntityOfPage as Record<string, unknown>), '@id': url, ...('url' in (out.mainEntityOfPage as object) ? { url } : {}) } : url;
    if (typeof out['@id'] === 'string') out['@id'] = `${url}#article`;
  }
  if (types.includes('BreadcrumbList') && Array.isArray(out.itemListElement) && out.itemListElement.length) {
    const items = out.itemListElement as Record<string, unknown>[];
    const last = items[items.length - 1];
    if (last) last.item = typeof last.item === 'object' && last.item ? { ...(last.item as Record<string, unknown>), '@id': url, ...('url' in (last.item as object) ? { url } : {}) } : url;
  }
  return out;
}
export function blogStaticHtml(base: string, article: BlogArticle) {
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  let output = base.replace(/(<meta[^>]*property="og:type"[^>]*content=")[^"]*/i, '$1article');
  if (article.hero_image_url) output = output.replace(/(<meta[^>]*(?:property="og:image"|name="twitter:image")[^>]*content=")[^"]*/gi, (_, prefix) => `${prefix}${escape(article.hero_image_url || '')}`);
  const schema = [article.json_ld, article.faq_json_ld].filter(Boolean).map(block => `<script data-rh="true" type="application/ld+json">${serializeSchema(articleSchema(block, articleUrl(article)))}</script>`).join('\n');
  output = output.replace(/<script\b[^>]*type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi, '').replace('</head>', `${schema}</head>`);
  output = output.replace(/<html([^>]*)>/i, (_, attrs: string) => `<html${attrs.replace(/\s+lang="[^"]*"/i, '')} lang="${escape(article.language_code || 'en')}">`);
  return output.replace('<div id="root"></div>', `<div id="root"><main class="blog-content">${article.content_html || ''}</main></div>`);
}