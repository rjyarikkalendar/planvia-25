// Admin-only audit: HEAD-check every photo URL in places.photos.
// Classifies each URL as ok / not_found / error / non_storage.
// Optional markBroken=true removes broken URLs from photos (or nulls the array),
// so the next backfill-places run picks them up.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ADMIN_EMAILS = (Deno.env.get("ADMIN_EMAILS") ?? "")
  .split(/[,\s]+/).map(s => s.trim().toLowerCase()).filter(Boolean);

const STORAGE_PREFIX = `${SUPABASE_URL}/storage/v1/object/public/images/`;

interface Body {
  limit?: number;       // places per batch (default 500)
  offset?: number;      // pagination (default 0)
  concurrency?: number; // parallel HEAD requests (default 10)
  markBroken?: boolean; // if true, strip broken URLs from places.photos
}

async function isAdmin(req: Request): Promise<boolean> {
  const taskToken = Deno.env.get("ADMIN_TASK_TOKEN");
  const provided = req.headers.get("x-admin-token");
  if (taskToken && provided && provided === taskToken) return true;

  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return false;
  if (token === SERVICE_ROLE) return true;

  const anonClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!);
  const { data, error } = await anonClient.auth.getUser(token);
  if (error || !data?.user?.email) return false;
  return ADMIN_EMAILS.includes(data.user.email.toLowerCase());
}

type UrlStatus = "ok" | "not_found" | "error" | "non_storage";

async function checkUrl(url: string): Promise<UrlStatus> {
  if (!url.startsWith(STORAGE_PREFIX)) return "non_storage";
  try {
    const r = await fetch(url, { method: "HEAD" });
    if (r.ok) return "ok";
    if (r.status === 404) return "not_found";
    return "error";
  } catch {
    return "error";
  }
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const idx = i++;
      if (idx >= items.length) return;
      out[idx] = await fn(items[idx]);
    }
  });
  await Promise.all(workers);
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  if (!(await isAdmin(req))) {
    return new Response(JSON.stringify({ error: "forbidden" }), {
      status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let body: Body = {};
  try { body = await req.json(); } catch { /* allow empty */ }
  const limit = Math.min(Math.max(body.limit ?? 500, 1), 2000);
  const offset = Math.max(body.offset ?? 0, 0);
  const concurrency = Math.min(Math.max(body.concurrency ?? 10, 1), 30);
  const markBroken = !!body.markBroken;

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE);

  const { data: rows, error, count } = await supabase
    .from("places")
    .select("id, name, photos", { count: "exact" })
    .not("photos", "is", null)
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const places = (rows || []).filter(r => Array.isArray(r.photos) && r.photos.length > 0);

  let checkedUrls = 0;
  let brokenUrls = 0;
  const statusTotals: Record<string, number> = { ok: 0, not_found: 0, error: 0, non_storage: 0 };
  const placesWithAnyBroken: Array<{ id: string; name: string; broken: number; total: number; goodLeft: number }> = [];
  const placesAllBroken: string[] = [];
  const updates: Array<{ id: string; goodUrls: string[] }> = [];

  for (const place of places) {
    const urls: string[] = place.photos;
    checkedUrls += urls.length;

    const statuses = await mapLimit(urls, concurrency, checkUrl);
    const goodUrls: string[] = [];
    let placeBroken = 0;
    statuses.forEach((s, i) => {
      statusTotals[s] = (statusTotals[s] ?? 0) + 1;
      if (s === "ok") goodUrls.push(urls[i]);
      else placeBroken++;
    });

    if (placeBroken > 0) {
      brokenUrls += placeBroken;
      placesWithAnyBroken.push({
        id: place.id,
        name: place.name,
        broken: placeBroken,
        total: urls.length,
        goodLeft: goodUrls.length,
      });
      if (goodUrls.length === 0) placesAllBroken.push(place.id);
      if (markBroken) updates.push({ id: place.id, goodUrls });
    }
  }

  let marked = 0;
  if (markBroken && updates.length > 0) {
    for (const u of updates) {
      const newPhotos = u.goodUrls.length > 0 ? u.goodUrls : null;
      const { error: upErr } = await supabase
        .from("places")
        .update({ photos: newPhotos })
        .eq("id", u.id);
      if (!upErr) marked++;
    }
  }

  return new Response(JSON.stringify({
    scanned_range: { offset, limit, total_with_photos: count ?? null },
    checked_places: places.length,
    checked_urls: checkedUrls,
    broken_urls: brokenUrls,
    status_totals: statusTotals,
    places_with_any_broken: placesWithAnyBroken.length,
    places_all_broken: placesAllBroken.length,
    marked_updated: marked,
    sample: placesWithAnyBroken.slice(0, 20),
    all_broken_ids: placesAllBroken.slice(0, 100),
  }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
