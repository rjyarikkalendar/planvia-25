// Runs before `vite dev` and `vite build` (predev/prebuild hooks); writes public/sitemap.xml.

import { writeFileSync, readdirSync } from "fs"
import { resolve } from "path"

const BASE_URL = "https://yourplanvia.com"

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
  { path: "/ai-planner", changefreq: "weekly", priority: "0.8" },
  { path: "/about", changefreq: "monthly", priority: "0.5" },
  { path: "/legal", changefreq: "yearly", priority: "0.3" },
  { path: "/releases", changefreq: "weekly", priority: "0.4" },
]

// One entry per release note; the filename date is the page-specific publication date.
try {
  const releaseFiles = readdirSync(resolve("docs/releases")).filter((f) =>
    /^\d{4}-\d{2}-\d{2}\.md$/.test(f),
  )
  for (const file of releaseFiles.sort()) {
    const date = file.replace(/\.md$/, "")
    entries.push({ path: `/releases/${date}`, lastmod: date, changefreq: "yearly", priority: "0.3" })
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

writeFileSync(resolve("public/sitemap.xml"), generateSitemap(entries))
console.log(`sitemap.xml written (${entries.length} entries)`)
