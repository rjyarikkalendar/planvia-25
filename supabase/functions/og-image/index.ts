// Dynamic Open Graph preview (1200x630 PNG) per SEO page.
// GET /og-image?title=...&subtitle=...  — public, cached by CDN for 7 days.
import React from "https://esm.sh/react@18.2.0";
import { ImageResponse } from "https://deno.land/x/og_edge@0.0.6/mod.ts";

const cors = { "Access-Control-Allow-Origin": "*" };

async function loadFont(text: string, weight: number): Promise<ArrayBuffer | null> {
  try {
    const css = await (await fetch(
      `https://fonts.googleapis.com/css2?family=Noto+Sans:wght@${weight}&text=${encodeURIComponent(text)}`,
      { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 6.1) AppleWebKit/533.2" } },
    )).text();
    const url = css.match(/src: url\((.+?)\) format/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch { return null; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const u = new URL(req.url);
  const title = (u.searchParams.get("title") || "planvia — AI travel trip planner").slice(0, 110);
  const subtitle = (u.searchParams.get("subtitle") || "Day-by-day itineraries, maps and hand-picked places").slice(0, 160);
  const all = `${title}${subtitle}planvia yourplanvia.com`;
  const [bold, regular] = await Promise.all([loadFont(all, 800), loadFont(all, 400)]);
  const fonts = [
    bold && { name: "Noto Sans", data: bold, weight: 800, style: "normal" },
    regular && { name: "Noto Sans", data: regular, weight: 400, style: "normal" },
  ].filter(Boolean);

  const h = React.createElement;
  const img = new ImageResponse(
    h("div", {
      style: {
        width: "100%", height: "100%", display: "flex", flexDirection: "column",
        justifyContent: "space-between", padding: "72px",
        background: "linear-gradient(135deg, #0F172A 0%, #1E293B 55%, #FF7F51 140%)",
        color: "#F8FAFC", fontFamily: "Noto Sans",
      },
    },
      h("div", { style: { display: "flex", fontSize: 40, fontWeight: 800, color: "#FF7F51" } }, "planvia"),
      h("div", { style: { display: "flex", flexDirection: "column" } },
        h("div", { style: { fontSize: title.length > 60 ? 56 : 72, fontWeight: 800, lineHeight: 1.1 } }, title),
        h("div", { style: { fontSize: 32, marginTop: 24, color: "#CBD5E1" } }, subtitle),
      ),
      h("div", { style: { display: "flex", fontSize: 26, color: "#94A3B8" } }, "yourplanvia.com"),
    ),
    { width: 1200, height: 630, fonts: fonts as any },
  );
  const headers = new Headers(img.headers);
  headers.set("Cache-Control", "public, max-age=604800, s-maxage=604800");
  headers.set("Access-Control-Allow-Origin", "*");
  return new Response(img.body, { status: 200, headers });
});
