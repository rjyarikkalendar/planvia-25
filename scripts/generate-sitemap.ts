// Runs before `vite dev` and `vite build` (predev/prebuild hooks).
// Writes public/sitemap.xml and caches the public catalog plans for the static-head Vite plugin.

import { writeFileSync, readdirSync, mkdirSync } from "fs"
import { resolve, dirname } from "path"
import { SITE_URL, planCity } from "../src/seo/pages"
import { BLOG_CACHE, CATALOG_CACHE, type CatalogPlan } from "./seo-static-heads"
import type { BlogArticle } from "../src/seo/blog"

const BASE_URL = SITE_URL
const API = "https://nuhiqahpbaqblcraazwn.supabase.co/functions/v1/api-plans"
const ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA"

async function fetchCatalog(): Promise<CatalogPlan[]> {
  const headers = { apikey: ANON, Authorization: `Bearer ${ANON}`, Accept: "application/json" }
  const out: CatalogPlan[] = []
  try {
    for (let page = 1; page <= 20; page++) {
      const res = await fetch(`${API}?page=${page}&size=50&lang=en&sort=newest`, { headers, signal: AbortSignal.timeout(15000) })
      if (!res.ok) break
      const data = await res.json()
      for (const p of data.items ?? []) {
        if (p.access !== "ALL") continue
        out.push({
          id: p.id,
          city: planCity(p.name, p.location?.city),
          days: p.total_days_planned ?? null,
          places: p.placeCount ?? 0,
          cover: p.cover_photo || p.photos?.[0] || null,
          updated: (p.updated_at || "").slice(0, 10) || undefined,
        })
      }
      if (page >= (data.totalPages ?? 1)) break
    }
  } catch (e) {
    console.warn("catalog fetch failed, plan pages skipped:", (e as Error).message)
  }
  return out
}

async function fetchBlog(): Promise<BlogArticle[]> {
  const out: BlogArticle[] = []
  for (let offset = 0; ; offset += 1000) {
    const res = await fetch(`https://nuhiqahpbaqblcraazwn.supabase.co/rest/v1/blg_articles?select=*&order=article_created_at.desc.nullslast,id.desc&offset=${offset}&limit=1000`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` }, signal: AbortSignal.timeout(15000) })
    if (!res.ok) throw new Error(`Blog snapshot unavailable: ${res.status}`)
    const articles = await res.json() as BlogArticle[]
    out.push(...articles)
    if (articles.length < 1000) return out
  }
}

interface SitemapEntry {
  path: string
  lastmod?: string
  changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never"
  priority?: string
}

// Static public routes only (auth, admin, payment, profile, dynamic plan routes excluded).
const entries: SitemapEntry[] = [
  { path: "/", changefreq: "weekly", priority: "1.0" },
  { path: "/plans", changefreq: "daily", priority: "0.9" },
  { path: "/blog", changefreq: "daily", priority: "0.8" },
  { path: "/ai-planner", changefreq: "weekly", priority: "0.8" },
  { path: "/booking", changefreq: "monthly", priority: "0.6" },
  { path: "/services/flights", changefreq: "monthly", priority: "0.5" },
  { path: "/services/trains", changefreq: "monthly", priority: "0.5" },
  { path: "/services/cars", changefreq: "monthly", priority: "0.5" },
  { path: "/services/esim", changefreq: "monthly", priority: "0.5" },
  { path: "/plus", changefreq: "monthly", priority: "0.6" },
  { path: "/about", changefreq: "monthly", priority: "0.5" },
  { path: "/legal", changefreq: "yearly", priority: "0.3" },
  { path: "/releases", changefreq: "weekly", priority: "0.4" },
]

// One entry per release note; the filename date is the page-specific publication date.
try {
  const releaseFiles = readdirSync(resolve("docs/releases")).filter((f) =>
    /^\d{4}-\d{2}-\d{2}[\w.-]*\.md$/.test(f),
  )
  for (const file of releaseFiles.sort()) {
    const date = file.replace(/\.md$/, "")
    entries.push({ path: `/releases/${date}`, lastmod: date.slice(0, 10), changefreq: "yearly", priority: "0.3" })
  }
} catch {
  // docs/releases missing — skip release entries
}

function generateSitemap(entries: SitemapEntry[]) {
  const urls = entries.map((e) =>
    [
      `  <url>`,
      `    <loc>${BASE_URL}${e.path}</loc>`,
      e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>` : null,
      e.changefreq ? `    <changefreq>${e.changefreq}</changefreq>` : null,
      e.priority ? `    <priority>${e.priority}</priority>` : null,
      `  </url>`,
    ]
      .filter(Boolean)
      .join("\n"),
  )

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...urls,
    `</urlset>`,
  ].join("\n")
}

const plans = await fetchCatalog()
for (const p of plans) entries.push({ path: `/plan/${p.id}`, lastmod: p.updated, changefreq: "weekly", priority: "0.7" })
mkdirSync(dirname(resolve(CATALOG_CACHE)), { recursive: true })
writeFileSync(resolve(CATALOG_CACHE), JSON.stringify(plans, null, 2))

const articles = await fetchBlog()
for (const article of articles) entries.push({ path: `/blog/${encodeURIComponent(article.slug)}`, lastmod: article.article_updated_at || undefined, changefreq: "weekly", priority: "0.7" })
writeFileSync(resolve(BLOG_CACHE), JSON.stringify(articles))

writeFileSync(resolve("public/sitemap.xml"), generateSitemap(entries))
console.log(`sitemap.xml written (${entries.length} entries)`)
