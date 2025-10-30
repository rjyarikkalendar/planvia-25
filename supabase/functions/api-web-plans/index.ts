// api-plans.ts
// Edge Function for trip plans (trip_plans + trip_plan_places + places)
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
function parseExpand(sp) {
  const raw = sp.getAll("expand");
  const list = raw.flatMap((v)=>v.split(",")).map((s)=>s.trim().toLowerCase()).filter(Boolean);
  return new Set(list);
}
function pathLastSegment(url) {
  const parts = url.pathname.split("/").filter(Boolean);
  if (!parts.length) return null;
  const last = parts[parts.length - 1];
  // если это имя самой функции, игнорируем
  if (/api-plans$/i.test(last)) return null;
  return last;
}
// ---------- shaping ----------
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
function formatPlanMeta(row, lang) {
  const ml = row?.multilingual?.[lang] || row?.multilingual?.en || {};
  const photos = row.photos ?? [];
  return {
    id: row.id,
    name: ml.name || row.name || null,
    description: ml.description || row.description || null,
    photos,
    cover_photo: photos?.[0] ?? null,
    created_at: row.created_at ?? null,
    updated_at: row.updated_at ?? null
  };
}
// ---------- helpers to build days ----------
function buildDays(tplRows, placesById, lang) {
  // group by day_number, order by order_number
  const map = new Map();
  for (const r of tplRows){
    const arr = map.get(r.day_number) ?? [];
    const p = placesById[r.place_id];
    if (p) arr.push({
      order: r.order_number,
      place: formatPlace(p, lang)
    });
    map.set(r.day_number, arr);
  }
  const days = Array.from(map.entries()).sort((a, b)=>a[0] - b[0]).map(([day, arr])=>({
      day,
      places: arr.sort((x, y)=>x.order - y.order).map((x)=>x.place)
    }));
  return days;
}
// ---------- main ----------
Deno.serve(async (req)=>{
  const url = new URL(req.url);
  const sp = url.searchParams;
  const lang = detectLang(req, url);
  const expand = parseExpand(sp);
  // robust id detection (query or last path segment)
  const idFromQuery = sp.get("id")?.trim() || null;
  const idFromPath = pathLastSegment(url);
  const planId = isUUID(idFromQuery) ? idFromQuery : isUUID(idFromPath) ? idFromPath : null;
  try {
    // =========================================================
    // GET
    // =========================================================
    if (req.method === "GET") {
      // ---------- single plan by id ----------
      if (planId) {
        const { data: plan, error: planErr } = await supabase.from("trip_plans").select("id,name,description,photos,multilingual,created_at,updated_at").eq("id", planId).maybeSingle();
        if (planErr) {
          return new Response(JSON.stringify({
            error: planErr.message
          }), {
            status: 500,
            headers: {
              "Content-Type": "application/json"
            }
          });
        }
        if (!plan) {
          return new Response(JSON.stringify({
            error: "Not found"
          }), {
            status: 404,
            headers: {
              "Content-Type": "application/json"
            }
          });
        }
        // fetch mapping
        const { data: tpl, error: tplErr } = await supabase.from("trip_plan_places").select("place_id,day_number,order_number").eq("trip_plan_id", planId).order("day_number", {
          ascending: true
        }).order("order_number", {
          ascending: true
        });
        if (tplErr) {
          return new Response(JSON.stringify({
            error: tplErr.message
          }), {
            status: 500,
            headers: {
              "Content-Type": "application/json"
            }
          });
        }
        const placeIds = Array.from(new Set((tpl ?? []).map((r)=>r.place_id)));
        let placesById = {};
        if (placeIds.length) {
          const { data: places, error: pErr } = await supabase.from("places").select("*").in("id", placeIds);
          if (pErr) {
            return new Response(JSON.stringify({
              error: pErr.message
            }), {
              status: 500,
              headers: {
                "Content-Type": "application/json"
              }
            });
          }
          placesById = Object.fromEntries((places ?? []).map((p)=>[
              p.id,
              p
            ]));
        }
        const meta = formatPlanMeta(plan, lang);
        const days = buildDays(tpl ?? [], placesById, lang);
        const placesCount = (tpl ?? []).length;
        const daysCount = days.length;
        return new Response(JSON.stringify({
          ...meta,
          daysCount,
          placesCount,
          days
        }), {
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      // ---------- list (no id) ----------
      const q = sp.get("q")?.trim() || null;
      // pagination: page/size
      const page = Math.max(parseInt(sp.get("page") ?? "1", 10), 1);
      const size = Math.min(parseInt(sp.get("size") ?? "20", 10), 100);
      const from = (page - 1) * size;
      const to = from + size - 1;
      // base query
      let query = supabase.from("trip_plans").select("id,name,description,photos,multilingual,created_at,updated_at", {
        count: "exact"
      });
      if (q) {
        query = query.ilike("name", `%${q}%`);
      }
      query = query.range(from, to);
      const { data: plans, error: listErr, count } = await query;
      if (listErr) {
        return new Response(JSON.stringify({
          error: listErr.message
        }), {
          status: 500,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      // counts (days/places) — вычислим по таблице связей для показанных планов
      const planIds = (plans ?? []).map((p)=>p.id);
      let statsByPlan = {};
      if (planIds.length) {
        const { data: mapRows, error: mapErr } = await supabase.from("trip_plan_places").select("trip_plan_id,day_number").in("trip_plan_id", planIds);
        if (mapErr) {
          return new Response(JSON.stringify({
            error: mapErr.message
          }), {
            status: 500,
            headers: {
              "Content-Type": "application/json"
            }
          });
        }
        // aggregate
        const tmp = {};
        for (const r of mapRows ?? []){
          const o = tmp[r.trip_plan_id] ?? {
            days: new Set(),
            count: 0
          };
          o.days.add(r.day_number);
          o.count += 1;
          tmp[r.trip_plan_id] = o;
        }
        statsByPlan = Object.fromEntries(Object.entries(tmp).map(([pid, v])=>[
            pid,
            {
              daysCount: v.days.size,
              placesCount: v.count
            }
          ]));
      }
      const items = (plans ?? []).map((row)=>({
          ...formatPlanMeta(row, lang),
          ...statsByPlan[row.id] ?? {
            daysCount: 0,
            placesCount: 0
          }
        }));
      // optional expand=places for list (be careful with payload size)
      if (expand.has("places") && items.length) {
        const ids = items.map((i)=>i.id);
        const { data: tplRows, error: tplErr } = await supabase.from("trip_plan_places").select("trip_plan_id,place_id,day_number,order_number").in("trip_plan_id", ids).order("day_number", {
          ascending: true
        }).order("order_number", {
          ascending: true
        });
        if (tplErr) {
          return new Response(JSON.stringify({
            error: tplErr.message
          }), {
            status: 500,
            headers: {
              "Content-Type": "application/json"
            }
          });
        }
        const allPlaceIds = Array.from(new Set((tplRows ?? []).map((r)=>r.place_id)));
        let placesById = {};
        if (allPlaceIds.length) {
          const { data: places, error: pErr } = await supabase.from("places").select("*").in("id", allPlaceIds);
          if (pErr) {
            return new Response(JSON.stringify({
              error: pErr.message
            }), {
              status: 500,
              headers: {
                "Content-Type": "application/json"
              }
            });
          }
          placesById = Object.fromEntries((places ?? []).map((p)=>[
              p.id,
              p
            ]));
        }
        const rowsByPlan = new Map();
        for (const r of tplRows ?? []){
          const arr = rowsByPlan.get(r.trip_plan_id) ?? [];
          arr.push(r);
          rowsByPlan.set(r.trip_plan_id, arr);
        }
        for (const it of items){
          const r = rowsByPlan.get(it.id) ?? [];
          it.days = buildDays(r, placesById, lang);
        }
      }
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
    // =========================================================
    // POST (create plan + optional mapping)
    // Body:
    // {
    //   name: string (required),
    //   description?: string,
    //   multilingual?: jsonb,
    //   photos?: string[],
    //   days?: Array<{ day?: number, places: Array<string | { id?: string, place_id?: string, order?: number }> }>
    // }
    // =========================================================
    if (req.method === "POST") {
      const body = await req.json();
      if (!body?.name || typeof body.name !== "string") {
        return new Response(JSON.stringify({
          error: "Field 'name' is required"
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
      const planInsert = {
        name: body.name,
        description: body.description ?? null,
        multilingual: body.multilingual ?? null,
        photos: body.photos ?? []
      };
      const { data: plan, error: insErr } = await supabase.from("trip_plans").insert(planInsert).select("id,name,description,photos,multilingual,created_at,updated_at").single();
      if (insErr) {
        return new Response(JSON.stringify({
          error: insErr.message
        }), {
          status: 500,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      // insert mapping if provided
      if (Array.isArray(body.days) && body.days.length) {
        const rows = [];
        for(let i = 0; i < body.days.length; i++){
          const dayObj = body.days[i];
          const dayNum = Number.isFinite(dayObj?.day) ? Number(dayObj.day) : i + 1;
          const placesArr = Array.isArray(dayObj?.places) ? dayObj.places : [];
          let order = 1;
          for (const p of placesArr){
            const pid = typeof p === "string" ? p : p?.place_id || p?.id;
            if (!isUUID(pid)) continue;
            const ord = typeof p === "object" && Number.isFinite(p?.order) ? Number(p.order) : order;
            rows.push({
              trip_plan_id: plan.id,
              place_id: pid,
              day_number: dayNum,
              order_number: ord
            });
            order++;
          }
        }
        if (rows.length) {
          const { error: mErr } = await supabase.from("trip_plan_places").insert(rows);
          if (mErr) {
            // best-effort rollback
            await supabase.from("trip_plan_places").delete().eq("trip_plan_id", plan.id);
            await supabase.from("trip_plans").delete().eq("id", plan.id);
            return new Response(JSON.stringify({
              error: mErr.message
            }), {
              status: 500,
              headers: {
                "Content-Type": "application/json"
              }
            });
          }
        }
      }
      // return created plan (expanded)
      const reqForCreated = new Request(url.origin + url.pathname + `?id=${plan.id}`, {
        method: "GET",
        headers: req.headers
      });
      return await Deno.serveHttp ? fetch(reqForCreated) : new Response(JSON.stringify(plan)); // fallback
    }
    // =========================================================
    // PUT (update plan meta; replace mapping if days provided)
    // =========================================================
    if (req.method === "PUT") {
      if (!planId) {
        return new Response(JSON.stringify({
          error: "Missing or invalid 'id' (UUID)"
        }), {
          status: 400,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      const body = await req.json();
      const update = {};
      if ("name" in body) update.name = body.name;
      if ("description" in body) update.description = body.description;
      if ("multilingual" in body) update.multilingual = body.multilingual;
      if ("photos" in body) {
        if (!Array.isArray(body.photos)) {
          return new Response(JSON.stringify({
            error: "photos must be an array of strings"
          }), {
            status: 400,
            headers: {
              "Content-Type": "application/json"
            }
          });
        }
        update.photos = body.photos;
      }
      if (Object.keys(update).length) {
        const { error: upErr } = await supabase.from("trip_plans").update(update).eq("id", planId);
        if (upErr) {
          return new Response(JSON.stringify({
            error: upErr.message
          }), {
            status: 500,
            headers: {
              "Content-Type": "application/json"
            }
          });
        }
      }
      // if days provided → replace the whole mapping
      if (Array.isArray(body.days)) {
        const { error: delErr } = await supabase.from("trip_plan_places").delete().eq("trip_plan_id", planId);
        if (delErr) {
          return new Response(JSON.stringify({
            error: delErr.message
          }), {
            status: 500,
            headers: {
              "Content-Type": "application/json"
            }
          });
        }
        const rows = [];
        for(let i = 0; i < body.days.length; i++){
          const dayObj = body.days[i];
          const dayNum = Number.isFinite(dayObj?.day) ? Number(dayObj.day) : i + 1;
          const placesArr = Array.isArray(dayObj?.places) ? dayObj.places : [];
          let order = 1;
          for (const p of placesArr){
            const pid = typeof p === "string" ? p : p?.place_id || p?.id;
            if (!isUUID(pid)) continue;
            const ord = typeof p === "object" && Number.isFinite(p?.order) ? Number(p.order) : order;
            rows.push({
              trip_plan_id: planId,
              place_id: pid,
              day_number: dayNum,
              order_number: ord
            });
            order++;
          }
        }
        if (rows.length) {
          const { error: insErr } = await supabase.from("trip_plan_places").insert(rows);
          if (insErr) {
            return new Response(JSON.stringify({
              error: insErr.message
            }), {
              status: 500,
              headers: {
                "Content-Type": "application/json"
              }
            });
          }
        }
      }
      // return updated plan (expanded)
      const reqForUpdated = new Request(url.origin + url.pathname + `?id=${planId}`, {
        method: "GET",
        headers: req.headers
      });
      return await Deno.serveHttp ? fetch(reqForUpdated) : new Response(JSON.stringify({
        id: planId
      }));
    }
    // =========================================================
    // DELETE (remove mapping first, then plan)
    // =========================================================
    if (req.method === "DELETE") {
      if (!planId) {
        return new Response(JSON.stringify({
          error: "Missing or invalid 'id' (UUID)"
        }), {
          status: 400,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      const { error: delMapErr } = await supabase.from("trip_plan_places").delete().eq("trip_plan_id", planId);
      if (delMapErr) {
        return new Response(JSON.stringify({
          error: delMapErr.message
        }), {
          status: 500,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      const { error: delPlanErr } = await supabase.from("trip_plans").delete().eq("id", planId);
      if (delPlanErr) {
        return new Response(JSON.stringify({
          error: delPlanErr.message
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
    // not allowed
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
