// Dynamic Open Graph preview (1200x630 PNG) per page.
// GET /og-image?title=...&subtitle=...&image=<allowed https url>&v=2 — public, CDN-cached 7 days.
import React from "https://esm.sh/react@18.2.0";
import { ImageResponse } from "https://deno.land/x/og_edge@0.0.6/mod.ts";

const cors = { "Access-Control-Allow-Origin": "*" };
const LOGO_URL = "https://goplanvia.com/__l5e/assets-v1/7901128a-284f-49bb-9381-f415f8a16ce1/logo-default.png";
const BRAND_LINE = "PlanVIA: AI Group Trip Planner · goplanvia.com";
const PRIMARY = "#FF7F51"; // site primary (header wordmark orange)
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// Only our own storage, our domain and the place-photo hosts we already use — no open image proxy.
function isAllowedImage(raw: string | null): URL | null {
  if (!raw) return null;
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  const h = u.hostname.toLowerCase();
  if (h === "nuhiqahpbaqblcraazwn.supabase.co") return u.pathname.startsWith("/storage/v1/object/public/") ? u : null;
  if (h === "goplanvia.com" || h === "www.goplanvia.com") return u;
  if (h === "upload.wikimedia.org") return u;
  if (/^lh\d\.googleusercontent\.com$/.test(h)) return u;
  return null;
}

async function toDataUri(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") || "").split(";")[0].trim();
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(type)) return null;
    const len = Number(res.headers.get("content-length") || 0);
    if (len > MAX_IMAGE_BYTES) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > MAX_IMAGE_BYTES) return null;
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return `data:${type};base64,${btoa(bin)}`;
  } catch { return null; }
}

async function loadFont(family: string, weight: number, text: string): Promise<ArrayBuffer | null> {
  try {
    const css = await (await fetch(
      `https://fonts.googleapis.com/css2?family=${family}:wght@${weight}&text=${encodeURIComponent(text)}`,
      { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 6.1) AppleWebKit/533.2" } },
    )).text();
    const url = css.match(/src: url\((.+?)\) format/)?.[1];
    return url ? await (await fetch(url)).arrayBuffer() : null;
  } catch { return null; }
}

function headlineSize(t: string) {
  if (t.length <= 28) return 76;
  if (t.length <= 44) return 64;
  if (t.length <= 64) return 54;
  return 46;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const u = new URL(req.url);
  const title = (u.searchParams.get("title") || "Plan trips with friends in minutes").slice(0, 90);
  const subtitle = (u.searchParams.get("subtitle") || "Day-by-day itineraries with maps and real places").slice(0, 120);
  const imageUrl = isAllowedImage(u.searchParams.get("image"));

  const [raleway, roboto, logo, bg] = await Promise.all([
    loadFont("Raleway", 800, `${title}PlanVIA`),
    loadFont("Roboto", 400, `${subtitle}${BRAND_LINE}`),
    toDataUri(LOGO_URL),
    imageUrl ? toDataUri(imageUrl.toString()) : Promise.resolve(null),
  ]);
  const fonts = [
    raleway && { name: "Raleway", data: raleway, weight: 800, style: "normal" },
    roboto && { name: "Roboto", data: roboto, weight: 400, style: "normal" },
  ].filter(Boolean);

  const h = React.createElement;
  // satori 0.4 has no line-clamp: cap height at two lines and clip.
  const hs = headlineSize(title);
  const clamp2 = (size: number, lh: number) => ({ display: "flex", maxHeight: Math.ceil(size * lh * 2), overflow: "hidden" });
  const img = new ImageResponse(
    h("div", {
      style: {
        width: "100%", height: "100%", display: "flex", position: "relative",
        background: "linear-gradient(135deg, #0F172A 0%, #1E293B 55%, #FF7F51 140%)",
        color: "#F8FAFC", fontFamily: "Roboto",
      },
    },
      bg && h("img", { src: bg, width: 1200, height: 630, style: { position: "absolute", top: 0, left: 0, width: 1200, height: 630, objectFit: "cover" } }),
      bg && h("div", { style: { position: "absolute", top: 0, left: 0, width: 1200, height: 630, background: "linear-gradient(180deg, rgba(15,23,42,0.72) 0%, rgba(15,23,42,0.62) 50%, rgba(15,23,42,0.88) 100%)" } }),
      h("div", { style: { position: "relative", display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: "56px 72px" } },
        h("div", { style: { display: "flex", alignItems: "center" } },
          logo && h("img", { src: logo, width: 72, height: 72, style: { width: 72, height: 72, borderRadius: 16, marginRight: 20 } }),
          h("div", { style: { fontFamily: "Raleway", fontWeight: 800, fontSize: 44, color: PRIMARY } }, "PlanVIA"),
        ),
        h("div", { style: { display: "flex", flexDirection: "column" } },
          h("div", { style: { ...clamp2(hs, 1.12), fontFamily: "Raleway", fontWeight: 800, fontSize: hs, lineHeight: 1.12 } }, title),
          h("div", { style: { ...clamp2(32, 1.3), fontSize: 32, marginTop: 22, color: "#CBD5E1", lineHeight: 1.3 } }, subtitle),
        ),
        h("div", { style: { display: "flex", fontSize: 26, color: "#94A3B8" } }, BRAND_LINE),
      ),
    ),
    { width: 1200, height: 630, fonts: fonts as any },
  );
  const headers = new Headers(img.headers);
  headers.set("Cache-Control", "public, max-age=604800, s-maxage=604800");
  headers.set("Access-Control-Allow-Origin", "*");
  return new Response(img.body, { status: 200, headers });
});
