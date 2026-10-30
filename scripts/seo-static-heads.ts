// Vite plugin: after the build, writes dist/<route>/index.html for every public route
// with that route's <head> already filled in (for link-preview bots that don't run JS).
// Copy comes from src/seo/pages.ts; catalog plans come from the prebuild cache.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "fs"
import { join, resolve } from "path"
import type { Plugin } from "vite"
import { PAGES, applyHeadToHtml, planPage, releaseNotePage, type PageMeta } from "../src/seo/pages"
import { BLOG_META, articleMeta, blogStaticHtml, type BlogArticle } from "../src/seo/blog"

export const CATALOG_CACHE = "node_modules/.cache/planvia-seo/catalog-plans.json"
export const BLOG_CACHE = "node_modules/.cache/planvia-seo/blog-articles.json"

export interface CatalogPlan {
  id: string
  city: string
  days: number | null
  places: number
  cover: string | null
  updated?: string
}

export function staticRouteMetas(root: string): PageMeta[] {
  const metas: PageMeta[] = [...Object.values(PAGES).filter((p) => p.path !== "/"), BLOG_META]
  try {
    for (const f of readdirSync(join(root, "docs/releases"))) {
      if (/^\d{4}-\d{2}-\d{2}[\w.-]*\.md$/.test(f)) metas.push(releaseNotePage(f.replace(/\.md$/, "")))
    }
  } catch { /* no release notes */ }
  const cache = join(root, CATALOG_CACHE)
  if (existsSync(cache)) {
    const plans = JSON.parse(readFileSync(cache, "utf8")) as CatalogPlan[]
    for (const p of plans) metas.push(planPage({ ...p, isPublic: true }))
  }
  return metas
}

export function seoStaticHeads(): Plugin {
  let root = process.cwd()
  let outDir = "dist"
  return {
    name: "planvia-seo-static-heads",
    apply: "build",
    configResolved(c) { root = c.root; outDir = resolve(c.root, c.build.outDir) },
    closeBundle() {
      const indexPath = join(outDir, "index.html")
      if (!existsSync(indexPath)) return
      const base = readFileSync(indexPath, "utf8")
      writeFileSync(indexPath, applyHeadToHtml(base, PAGES.home))
      const metas = staticRouteMetas(root)
      for (const m of metas) {
        const dir = join(outDir, m.path.replace(/^\//, ""))
        mkdirSync(dir, { recursive: true })
        writeFileSync(join(dir, "index.html"), applyHeadToHtml(base, m))
      }
      const blogCache = join(root, BLOG_CACHE)
      if (existsSync(blogCache)) {
        const articles = JSON.parse(readFileSync(blogCache, "utf8")) as BlogArticle[]
        for (const article of articles) {
          const meta = articleMeta(article)
          const dir = join(outDir, meta.path.replace(/^\//, ""))
          mkdirSync(dir, { recursive: true })
          writeFileSync(join(dir, "index.html"), blogStaticHtml(applyHeadToHtml(base, meta), article))
        }
      }
      console.log(`[seo-static-heads] wrote ${metas.length + 1} static heads`)
    },
  }
}
