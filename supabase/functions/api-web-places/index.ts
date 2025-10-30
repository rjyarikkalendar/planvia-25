// api-places.ts
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
const supabaseUrl = Deno.env.get("SUPABASE_URL");
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
};
const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    persistSession: false
  }
});
// ---------- utils ----------
const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$/;
function isUUID(v) {
  return !!v && UUID_RE.test(v);
}
function detectLang(req, url) {
  const q = url.searchParams.get("lang");
  if (q) return q.toLowerCase();
  const h = req.headers.get("Accept-Language");
  if (h) return h.split(",")[0].slice(0, 2).toLowerCase();
  return "en";
}
function parseTypes(sp) {
  const raw = sp.getAll("type");
  const list = raw.flatMap((v)=>v.split(",")).map((s)=>s.trim()).filter(Boolean);
  return Array.from(new Set(list));
}
function pathLastSegment(url) {
  const parts = url.pathname.split("/").filter(Boolean);
  if (!parts.length) return null;
  const last = parts[parts.length - 1];
  // если это имя самой функции (api-places), игнорируем
  if (/api-places$/i.test(last)) return null;
  return last;
}
// ---------- response shaping ----------
function formatPlace(row, lang) {
  const ml = row?.multilingual?.[lang] || row?.multilingual?.en || {};
  return {
    id: row.id,
    google_place_id: row.google_place_id,
    lat: row.latitude,
    lng: row.longitude,
    rating: row.rating ?? null,
    types: row.types ?? [],
    photos: row.photos ?? [],
    name: ml.name || row.name || null,
    address: ml.address || row.address || null,
    description: ml.description || row.description || null
  };
}
Deno.serve(async (req)=>{
  const url = new URL(req.url);
  const sp = url.searchParams;
  const lang = detectLang(req, url);
  // ---- robust ID detection ----
  const hasIdParam = sp.has("id") || sp.has("placeId") || sp.has("google_place_id");
  const idFromQuery = (sp.get("id") ?? sp.get("placeId"))?.trim() || null;
  const gpidFromQuery = sp.get("google_place_id")?.trim() || null;
  const idFromPath = pathLastSegment(url);
  // if the last path segment looks like UUID, prefer it as ID
  const detectedId = isUUID(idFromPath) ? idFromPath : idFromQuery;
  try {
    // ========== GET ==========
    if (req.method === "GET") {
      // --- single by id (UUID in query/path) ---
      if (hasIdParam || isUUID(detectedId)) {
        // если пользователь явно передал id, но он не похож на UUID — сообщим 400, не падаем в список
        if (sp.has("id") || sp.has("placeId") || isUUID(idFromPath)) {
          if (!isUUID(detectedId)) {
            return new Response(JSON.stringify({
              error: "Invalid UUID in 'id'. Expected 8-4-4-4-12 format."
            }), {
              status: 400,
              headers: {
                "Content-Type": "application/json"
              }
            });
          }
        }
        if (isUUID(detectedId)) {
          const { data, error } = await supabase.from("places").select("*").eq("id", detectedId).maybeSingle();
          if (error) {
            return new Response(JSON.stringify({
              error: error.message
            }), {
              status: 500,
              headers: {
                "Content-Type": "application/json"
              }
            });
          }
          if (!data) {
            return new Response(JSON.stringify({
              error: "Not found"
            }), {
              status: 404,
              headers: {
                "Content-Type": "application/json"
              }
            });
          }
          return new Response(JSON.stringify(formatPlace(data, lang)), {
            headers: {
              "Content-Type": "application/json"
            }
          });
        }
      }
      // --- single by google_place_id ---
      if (gpidFromQuery) {
        const { data, error } = await supabase.from("places").select("*").eq("google_place_id", gpidFromQuery).maybeSingle();
        if (error) {
          return new Response(JSON.stringify({
            error: error.message
          }), {
            status: 500,
            headers: {
              "Content-Type": "application/json"
            }
          });
        }
        if (!data) {
          return new Response(JSON.stringify({
            error: "Not found"
          }), {
            status: 404,
            headers: {
              "Content-Type": "application/json"
            }
          });
        }
        return new Response(JSON.stringify(formatPlace(data, lang)), {
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      // --- list with filters/pagination ---
      const q = sp.get("q")?.trim() || null;
      // pagination via page/size
      const page = Math.max(parseInt(sp.get("page") ?? "1", 10), 1);
      const size = Math.min(parseInt(sp.get("size") ?? "20", 10), 100);
      const from = (page - 1) * size;
      const to = from + size - 1;
      // filters
      const types = parseTypes(sp);
      const minRating = parseFloat(sp.get("minRating") ?? "0");
      const maxRating = parseFloat(sp.get("maxRating") ?? "5");
      let query = supabase.from("places").select("*", {
        count: "exact"
      });
      if (q) query = query.ilike("name", `%${q}%`);
      if (types.length) query = query.overlaps("types", types);
      if (!isNaN(minRating)) query = query.gte("rating", minRating);
      if (!isNaN(maxRating)) query = query.lte("rating", maxRating);
      query = query.range(from, to);
      const { data, error, count } = await query;
      if (error) {
        return new Response(JSON.stringify({
          error: error.message
        }), {
          status: 500,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      const items = (data ?? []).map((row)=>formatPlace(row, lang));
      return new Response(JSON.stringify({
        items,
        page,
        size,
        total: count ?? 0,
        totalPages: count ? Math.ceil(count / size) : 0
      }), {
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    // ========== POST (create) ==========
    if (req.method === "POST") {
      const body = await req.json();
      // lightweight validation
      if (body.rating != null && (typeof body.rating !== "number" || body.rating < 0 || body.rating > 5)) {
        return new Response(JSON.stringify({
          error: "rating must be a number between 0 and 5"
        }), {
          status: 400,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      if (body.types && !Array.isArray(body.types)) {
        return new Response(JSON.stringify({
          error: "types must be an array of strings"
        }), {
          status: 400,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      if (body.photos && !Array.isArray(body.photos)) {
        return new Response(JSON.stringify({
          error: "photos must be an array of strings"
        }), {
          status: 400,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      const { data, error } = await supabase.from("places").insert(body).select().single();
      if (error) {
        return new Response(JSON.stringify({
          error: error.message
        }), {
          status: 500,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      return new Response(JSON.stringify(data), {
        status: 201,
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    // ========== PUT (update by id) ==========
    if (req.method === "PUT") {
      // поддерживаем id в query и/или в пути
      if (!isUUID(detectedId)) {
        return new Response(JSON.stringify({
          error: "Missing or invalid 'id' (UUID) for update"
        }), {
          status: 400,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      const body = await req.json();
      if (body.rating != null && (typeof body.rating !== "number" || body.rating < 0 || body.rating > 5)) {
        return new Response(JSON.stringify({
          error: "rating must be a number between 0 and 5"
        }), {
          status: 400,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      if (body.types && !Array.isArray(body.types)) {
        return new Response(JSON.stringify({
          error: "types must be an array of strings"
        }), {
          status: 400,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      if (body.photos && !Array.isArray(body.photos)) {
        return new Response(JSON.stringify({
          error: "photos must be an array of strings"
        }), {
          status: 400,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      const { data, error } = await supabase.from("places").update(body).eq("id", detectedId).select().maybeSingle();
      if (error) {
        return new Response(JSON.stringify({
          error: error.message
        }), {
          status: 500,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      if (!data) {
        return new Response(JSON.stringify({
          error: "Not found"
        }), {
          status: 404,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      return new Response(JSON.stringify(data), {
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    // ========== DELETE (by id) ==========
    if (req.method === "DELETE") {
      if (!isUUID(detectedId)) {
        return new Response(JSON.stringify({
          error: "Missing or invalid 'id' (UUID) for delete"
        }), {
          status: 400,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      const { error } = await supabase.from("places").delete().eq("id", detectedId);
      if (error) {
        return new Response(JSON.stringify({
          error: error.message
        }), {
          status: 500,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      return new Response(JSON.stringify({
        success: true
      }), {
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    // method not allowed
    return new Response(JSON.stringify({
      error: "Method not allowed"
    }), {
      status: 405,
      headers: {
        "Content-Type": "application/json"
      }
    });
  } catch (e) {
    return new Response(JSON.stringify({
      error: String(e)
    }), {
      status: 500,
      headers: {
        "Content-Type": "application/json"
      }
    });
  }
});
