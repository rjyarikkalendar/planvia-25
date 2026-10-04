// api-plans.ts
// Edge Function for trip plans (trip_plans + trip_plan_places + places)
import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";
const supabaseUrl = Deno.env.get("SUPABASE_URL");
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-session-fingerprint",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS"
};

// маленький хелпер, чтобы ко всем ответам приклеить CORS
function withCors(body, init = {}) {
  const headers = new Headers(init.headers || {});
  for (const [k, v] of Object.entries(corsHeaders)){
    if (!headers.has(k)) headers.set(k, v);
  }
  return new Response(body, {
    ...init,
    headers
  });
}
serve(async (req)=>{
  // Preflight
  if (req.method === "OPTIONS") {
    return withCors(null, {
      status: 204
    });
  }
  const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      persistSession: false
    }
  });

  // Resolve the caller (if any) and whether they may edit the given plan.
  // Editing is allowed for:
  //  - the plan owner (JWT match)
  //  - admins
  //  - TEMPORARY plans only when the request carries the same session fingerprint
  //    that was recorded at creation (header x-session-fingerprint).
  async function assertCanEdit(planId) {
    const { data: plan, error } = await supabase
      .from("trip_plans")
      .select("id, user_id, access, session_fingerprint")
      .eq("id", planId)
      .maybeSingle();
    if (error || !plan) {
      return { ok: false, status: 404, message: "Plan not found" };
    }

    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    let user = null;
    if (token && token !== anonKey) {
      const { data: userData } = await supabase.auth.getUser(token);
      user = userData?.user || null;
    }
    let isAdmin = false;
    if (user) {
      const { data: roles } = await supabase
        .from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin");
      isAdmin = !!(roles && roles.length > 0);
    }

    if (isAdmin) return { ok: true, plan };

    if (plan.access === "TEMPORARY") {
      // Legacy TEMPORARY plans without a stored fingerprint remain editable
      // (backward compat); newly created ones require a fingerprint match.
      const fp = (req.headers.get("x-session-fingerprint") || "").trim().slice(0, 128);
      if (!plan.session_fingerprint) return { ok: true, plan };
      if (fp && fp === plan.session_fingerprint) return { ok: true, plan };
      return { ok: false, status: 403, message: "This draft belongs to another session" };
    }

    if (!user) {
      return { ok: false, status: 403, message: "Read-only plan: sign in as the owner to edit" };
    }
    if (plan.user_id && plan.user_id === user.id) return { ok: true, plan };
    return { ok: false, status: 403, message: "You don't have permission to edit this plan" };
  }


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
      updated_at: row.updated_at ?? null,
      access: row.access ?? null,
      expires_at: row.expires_at ?? null,
      user_id: row.user_id ?? null,
      generation_status: row.generation_status ?? "done",
      total_days_planned: row.total_days_planned ?? null,
      days_generated: row.days_generated ?? null,
      generation_error: row.generation_error ?? null,
      session_fingerprint: row.session_fingerprint ?? null,
      location: row.location ?? null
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
        tppId: r.id,
        place: formatPlace(p, lang)
      });
      map.set(r.day_number, arr);
    }
    const days = Array.from(map.entries()).sort((a, b)=>a[0] - b[0]).map(([day, arr])=>({
        day,
        places: arr.sort((x, y)=>x.order - y.order).map((x)=>({ ...x.place, tpp_id: x.tppId }))
      }));
    return days;
  }
  // ---------- main ----------  (БЕЗ вложенного Deno.serve)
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
        const { data: plan, error: planErr } = await supabase.from("trip_plans").select("id,name,description,photos,multilingual,created_at,updated_at,access,expires_at,user_id,total_days_planned,days_generated,generation_status,generation_error,session_fingerprint,location").eq("id", planId).maybeSingle();
        if (planErr) {
          return withCors(JSON.stringify({
            error: planErr.message
          }), {
            status: 500,
            headers: {
              "Content-Type": "application/json"
            }
          });
        }
        if (!plan) {
          return withCors(JSON.stringify({
            error: "Not found"
          }), {
            status: 404,
            headers: {
              "Content-Type": "application/json"
            }
          });
        }
        // fetch mapping
        const { data: tpl, error: tplErr } = await supabase.from("trip_plan_places").select("id,place_id,day_number,order_number").eq("trip_plan_id", planId).order("day_number", {
          ascending: true
        }).order("order_number", {
          ascending: true
        });
        if (tplErr) {
          return withCors(JSON.stringify({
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
            return withCors(JSON.stringify({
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
        return withCors(JSON.stringify({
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
      // base query - only show public (ALL) plans on listing
      let query = supabase.from("trip_plans").select("id,name,description,photos,multilingual,created_at,updated_at,total_days_planned,days_generated,generation_status", {
        count: "exact"
      }).eq("access", "ALL");
      if (q) {
        query = query.ilike("name", `%${q}%`);
      }
      query = query.range(from, to);
      const { data: plans, error: listErr, count } = await query;
      if (listErr) {
        return withCors(JSON.stringify({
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
          return withCors(JSON.stringify({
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
          return withCors(JSON.stringify({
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
            return withCors(JSON.stringify({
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
      return withCors(JSON.stringify({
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
        return withCors(JSON.stringify({
          error: "Field 'name' is required"
        }), {
          status: 400,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      if (body.photos && !Array.isArray(body.photos)) {
        return withCors(JSON.stringify({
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
        return withCors(JSON.stringify({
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
            return withCors(JSON.stringify({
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
      // в оригинале у тебя был fetch — он тут сохранён; перевешивать CORS не нужно, т.к. ниже мы возвращаем свой ответ
      const createdResp = await globalThis.fetch?.(reqForCreated).catch(()=>null);
      if (createdResp && createdResp.ok) {
        const bodyJson = await createdResp.json();
        return withCors(JSON.stringify(bodyJson), {
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      // fallback
      return withCors(JSON.stringify(plan), {
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    // =========================================================
    // PUT (update plan meta; replace mapping if days provided)
    // =========================================================
    if (req.method === "PUT") {
      if (!planId) {
        return withCors(JSON.stringify({
          error: "Missing or invalid 'id' (UUID)"
        }), {
          status: 400,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      const gate = await assertCanEdit(planId);
      if (!gate.ok) {
        return withCors(JSON.stringify({ error: gate.message }), {
          status: gate.status,
          headers: { "Content-Type": "application/json" }
        });
      }
      const body = await req.json();

      const update = {};
      if ("name" in body) update.name = body.name;
      if ("description" in body) update.description = body.description;
      if ("multilingual" in body) update.multilingual = body.multilingual;
      if ("photos" in body) {
        if (!Array.isArray(body.photos)) {
          return withCors(JSON.stringify({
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
          return withCors(JSON.stringify({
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
        // Build new rows first; never wipe the plan before we know the
        // replacement is valid (stale place ids → FK error → lost days).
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
            rows.push({ trip_plan_id: planId, place_id: pid, day_number: dayNum, order_number: ord });
            order++;
          }
        }
        const { data: oldRows } = await supabase
          .from("trip_plan_places")
          .select("place_id, day_number, order_number")
          .eq("trip_plan_id", planId);
        if (rows.length === 0 && (oldRows?.length ?? 0) > 0) {
          return withCors(JSON.stringify({ error: "Refusing to replace plan with empty days" }), {
            status: 400, headers: { "Content-Type": "application/json" }
          });
        }
        // Drop references to places that no longer exist (e.g. replaced during generation)
        const ids = [...new Set(rows.map((r) => r.place_id))];
        let validRows = rows;
        if (ids.length) {
          const { data: existing } = await supabase.from("places").select("id").in("id", ids);
          const ok = new Set((existing ?? []).map((x) => x.id));
          validRows = rows.filter((r) => ok.has(r.place_id));
          if (validRows.length === 0 && (oldRows?.length ?? 0) > 0) {
            return withCors(JSON.stringify({ error: "Plan changed meanwhile, please reload" }), {
              status: 409, headers: { "Content-Type": "application/json" }
            });
          }
        }
        const { error: delErr } = await supabase.from("trip_plan_places").delete().eq("trip_plan_id", planId);
        if (delErr) {
          return withCors(JSON.stringify({ error: delErr.message }), {
            status: 500, headers: { "Content-Type": "application/json" }
          });
        }
        if (validRows.length) {
          const { error: insErr } = await supabase.from("trip_plan_places").insert(validRows);
          if (insErr) {
            // Restore previous mapping so the user never loses their days
            if (oldRows?.length) {
              await supabase.from("trip_plan_places").insert(
                oldRows.map((r) => ({ ...r, trip_plan_id: planId }))
              );
            }
            return withCors(JSON.stringify({ error: insErr.message }), {
              status: 500, headers: { "Content-Type": "application/json" }
            });
          }
        }
      }
      // return updated plan (expanded)
      const reqForUpdated = new Request(url.origin + url.pathname + `?id=${planId}`, {
        method: "GET",
        headers: req.headers
      });
      const updatedResp = await globalThis.fetch?.(reqForUpdated).catch(()=>null);
      if (updatedResp && updatedResp.ok) {
        const bodyJson = await updatedResp.json();
        return withCors(JSON.stringify(bodyJson), {
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      return withCors(JSON.stringify({
        id: planId
      }), {
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    // =========================================================
    // DELETE (remove mapping first, then plan)
    // =========================================================
    if (req.method === "DELETE") {
      if (!planId) {
        return withCors(JSON.stringify({
          error: "Missing or invalid 'id' (UUID)"
        }), {
          status: 400,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      const gateDel = await assertCanEdit(planId);
      if (!gateDel.ok) {
        return withCors(JSON.stringify({ error: gateDel.message }), {
          status: gateDel.status,
          headers: { "Content-Type": "application/json" }
        });
      }
      const { error: delMapErr } = await supabase.from("trip_plan_places").delete().eq("trip_plan_id", planId);

      if (delMapErr) {
        return withCors(JSON.stringify({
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
        return withCors(JSON.stringify({
          error: delPlanErr.message
        }), {
          status: 500,
          headers: {
            "Content-Type": "application/json"
          }
        });
      }
      return withCors(JSON.stringify({
        success: true
      }), {
        headers: {
          "Content-Type": "application/json"
        }
      });
    }
    // not allowed
    return withCors(JSON.stringify({
      error: "Method not allowed"
    }), {
      status: 405,
      headers: {
        "Content-Type": "application/json"
      }
    });
  } catch (e) {
    return withCors(JSON.stringify({
      error: String(e)
    }), {
      status: 500,
      headers: {
        "Content-Type": "application/json"
      }
    });
  }
});
