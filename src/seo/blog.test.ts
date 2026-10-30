import { describe, it, expect } from 'vitest';
import { articleSchema, serializeSchema } from './blog';
import { cleanHtml } from '../../supabase/functions/blg-sync/clean';

describe('blog safety rules', () => {
  it('repoints article and final breadcrumb inside graph without changing author and publisher', () => {
    const url = 'https://goplanvia.com/blog/guide';
    const data = { '@graph': [{ '@type': 'Article', url: 'https://goplanvia.com/guide', mainEntityOfPage: { '@id': 'https://goplanvia.com/guide' }, author: { url: 'https://goplanvia.com/' }, publisher: { url: 'https://goplanvia.com/' } }, { '@type': 'BreadcrumbList', itemListElement: [{ item: 'https://goplanvia.com/' }, { item: 'https://goplanvia.com/guide' }] }] };
    expect(articleSchema(data, url)).toEqual({ '@graph': [{ '@type': 'Article', url, mainEntityOfPage: { '@id': url }, author: { url: 'https://goplanvia.com/' }, publisher: { url: 'https://goplanvia.com/' } }, { '@type': 'BreadcrumbList', itemListElement: [{ item: 'https://goplanvia.com/' }, { item: url }] }] });
  });
  it('prevents script breakout in serialized schema', () => {
    expect(serializeSchema({ name: '</script><script>alert(1)</script>' })).not.toContain('<');
  });
  it('removes executable attributes, forbidden URLs and elements while preserving allowed embeds', () => {
    const result = cleanHtml('<script type="application/ld+json">{}</script><a onclick="bad()" href="java&#115;cript:alert(1)">Link</a><img src="data:text/html,bad" onerror="bad()"><object>bad</object><embed src="evil"><base href="evil"><iframe src="https://evil.com" srcdoc="bad"></iframe><iframe src="https://www.youtube.com/embed/abc" onload="bad()"></iframe>');
    expect(result).toBe('<a>Link</a><img><iframe src="https://www.youtube.com/embed/abc" sandbox="allow-scripts allow-same-origin allow-presentation"></iframe>');
  });
});