import { Link, Navigate, useParams } from 'react-router-dom';
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Helmet } from 'react-helmet-async';
import { ArrowLeft, ArrowUpRight, Loader2, Newspaper } from 'lucide-react';
import MainNav from '@/components/MainNav';
import PageHead from '@/components/PageHead';
import OptimizedImage from '@/components/OptimizedImage';
import { Button } from '@/components/ui/button';
import { fetchBlogArticle, fetchBlogArticles } from '@/api/blog';
import { BLOG_META, articleMeta, articleSchema, articleUrl, serializeSchema, type BlogArticle } from '@/seo/blog';
import { BRAND_LINE } from '@/seo/pages';
import '@/styles/blog.css';
const dateLabel = (date: string | null, language: string | null) => date ? new Date(date).toLocaleDateString(language || 'en', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
function ArticleHead({ article }: { article: BlogArticle }) {
  const meta = articleMeta(article), url = articleUrl(article);
  useEffect(() => {
    const inherited = Array.from(document.head.querySelectorAll('script[type="application/ld+json"]:not([data-rh])'));
    inherited.forEach(script => script.remove());
    return () => inherited.forEach(script => document.head.appendChild(script));
  }, []);
  return <Helmet prioritizeSeoTags htmlAttributes={{ lang: article.language_code || 'en' }}>
    <title>{meta.title}</title><meta name="description" content={meta.description} /><link rel="canonical" href={url} />
    <meta property="og:site_name" content={BRAND_LINE} /><meta property="og:type" content="article" />
    <meta property="og:title" content={meta.title} /><meta property="og:description" content={meta.description} /><meta property="og:url" content={url} />
    {article.hero_image_url && <meta property="og:image" content={article.hero_image_url} />}
    <meta name="twitter:card" content="summary_large_image" /><meta name="twitter:title" content={meta.title} /><meta name="twitter:description" content={meta.description} />
    {article.hero_image_url && <meta name="twitter:image" content={article.hero_image_url} />}
    {[article.json_ld, article.faq_json_ld].filter(Boolean).map((block, index) => <script key={index} type="application/ld+json">{serializeSchema(articleSchema(block, url))}</script>)}
  </Helmet>;
}
export default function Blog() {
  const { slug } = useParams();
  const query = useQuery<BlogArticle[] | BlogArticle | null>({ queryKey: ['blog', slug ?? 'index'], queryFn: () => slug ? fetchBlogArticle(slug) : fetchBlogArticles() });
  const article = slug && query.data && !Array.isArray(query.data) ? query.data : null;
  const articles = !slug && Array.isArray(query.data) ? query.data : [];
  if (article && article.slug !== slug) return <Navigate to={`/blog/${encodeURIComponent(article.slug)}`} replace />;
  return <div className="min-h-screen bg-background text-foreground">
    <MainNav />
    {article ? <ArticleHead article={article} /> : <PageHead meta={slug ? { ...BLOG_META, path: `/blog/${encodeURIComponent(slug)}`, title: 'Article Not Found | PlanVIA', noindex: true } : BLOG_META} />}
    <main className="container mx-auto max-w-6xl px-4 py-10 sm:py-14">
      {slug && <Button asChild variant="ghost" className="mb-8 -ml-3"><Link to="/blog"><ArrowLeft className="mr-2 h-4 w-4" />Back to blog</Link></Button>}
      {query.isLoading ? <div role="status" className="flex min-h-64 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        : query.isError ? <div className="py-16 text-center"><p className="mb-4 text-muted-foreground">Articles couldn't be loaded.</p><Button variant="outline" onClick={() => query.refetch()}>Try again</Button></div>
        : slug ? article ? <article lang={article.language_code || 'en'} className="blog-content mx-auto max-w-3xl" dangerouslySetInnerHTML={{ __html: article.content_html ?? '' }} /> : <div className="py-16"><h1 className="mb-4 text-3xl font-bold">Article not found</h1><p className="text-muted-foreground">This article is no longer available.</p></div>
        : <><div className="mb-10 border-b border-border pb-8"><p className="mb-3 text-sm font-medium text-primary">PlanVIA journal</p><h1 className="text-3xl font-bold sm:text-4xl">Travel alerts & guides</h1></div>
          {articles.length ? <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">{articles.map(post => <article key={post.id} lang={post.language_code || 'en'} className="overflow-hidden rounded-lg border border-border bg-card"><Link to={`/blog/${encodeURIComponent(post.slug)}`} className="group block h-full">
            {post.hero_image_url && <OptimizedImage src={post.hero_image_url} alt={post.title} className="aspect-[16/10] w-full object-cover" />}
            <div className="p-5"><time dateTime={post.article_created_at ?? undefined} className="text-xs text-muted-foreground">{dateLabel(post.article_created_at, post.language_code)}</time><h2 className="mb-3 mt-3 text-xl font-semibold leading-snug group-hover:text-primary">{post.title}</h2>{post.meta_description && <p className="mb-5 text-sm leading-relaxed text-muted-foreground">{post.meta_description}</p>}<ArrowUpRight className="h-5 w-5 text-primary" aria-hidden="true" /></div>
          </Link></article>)}</div> : <div className="py-16 text-center"><Newspaper className="mx-auto mb-4 h-8 w-8 text-muted-foreground" /><p className="text-muted-foreground">No articles published yet.</p></div>}</>}
    </main>
  </div>;
}