import { supabase } from '@/integrations/supabase/client';
import type { BlogArticle } from '@/seo/blog';
export async function fetchBlogArticles(): Promise<BlogArticle[]> {
  const articles: BlogArticle[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.from('blg_articles').select('*').order('article_created_at', { ascending: false, nullsFirst: false }).order('id', { ascending: false }).range(offset, offset + 999);
    if (error) throw error;
    articles.push(...(data ?? []));
    if (!data || data.length < 1000) return articles;
  }
}
export async function fetchBlogArticle(slug: string): Promise<BlogArticle | null> {
  const direct = await supabase.from('blg_articles').select('*').eq('slug', slug).maybeSingle();
  if (direct.error) throw direct.error;
  if (direct.data) return direct.data;
  const previous = await supabase.from('blg_articles').select('*').contains('previous_slugs', [slug]).limit(1).maybeSingle();
  if (previous.error) throw previous.error;
  return previous.data;
}