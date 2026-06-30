// Edge function: POST /functions/v1/plans-clone/{planId}
// Clones a publicly accessible (access = 'ALL') trip plan into the calling
// user's account as access='PERSON'. Requires a valid JWT.
import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const url = new URL(req.url);
    const parts = url.pathname.split("/").filter(Boolean);
    const planId = parts[parts.length - 1];
    if (!planId || planId === "plans-clone") {
      return json({ success: false, error: "missing_plan_id" }, 400);
    }

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;

    const auth = req.headers.get("Authorization") || "";
    const token = auth.replace(/^Bearer\s+/i, "");
    if (!token) return json({ success: false, error: "unauthorized" }, 401);

    const userClient = createClient(SUPABASE_URL, ANON, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: userData, error: uErr } = await userClient.auth.getUser();
    if (uErr || !userData?.user) return json({ success: false, error: "unauthorized" }, 401);
    const userId = userData.user.id;

    const svc = createClient(SUPABASE_URL, SERVICE);

    // Load source plan
    const { data: src, error: srcErr } = await svc
      .from("trip_plans")
      .select("*")
      .eq("id", planId)
      .single();
    if (srcErr || !src) return json({ success: false, error: "plan_not_found" }, 404);

    // Allow cloning only public ('ALL') plans or own plans
    if (src.access !== "ALL" && src.user_id !== userId) {
      return json({ success: false, error: "forbidden" }, 403);
    }

    // Insert clone
    const { id: _id, created_at: _c, updated_at: _u, user_id: _uid, access: _a,
      expires_at: _e, views_count: _v, ...rest } = src as Record<string, any>;
    const { data: cloned, error: clErr } = await svc
      .from("trip_plans")
      .insert({
        ...rest,
        user_id: userId,
        access: "PERSON",
        views_count: 0,
        name: src.name,
      })
      .select("id")
      .single();
    if (clErr || !cloned) return json({ success: false, error: clErr?.message || "clone_failed" }, 500);

    // Copy places
    const { data: places } = await svc
      .from("trip_plan_places")
      .select("place_id, day_number, order_number")
      .eq("trip_plan_id", planId);
    if (places && places.length) {
      const rows = places.map((p) => ({ ...p, trip_plan_id: cloned.id }));
      await svc.from("trip_plan_places").insert(rows);
    }

    return json({ success: true, tripPlanId: cloned.id });
  } catch (e: any) {
    console.error("[plans-clone] error:", e);
    return json({ success: false, error: e?.message || "internal_error" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
