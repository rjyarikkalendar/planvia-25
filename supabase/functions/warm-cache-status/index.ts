// Read-only endpoint that returns warm-cache job progress from the DB.
// UI polls this every ~30s instead of relying on per-worker memory.
//
// GET-style: action=list returns recent jobs; action=get + jobId returns one.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  try {
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (token !== serviceRoleKey) {
      const { data: { user }, error } = token ? await supabase.auth.getUser(token) : { data: { user: null }, error: null };
      if (error || !user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const { data: admin } = await supabase.rpc('has_role', { _user_id: user.id, _role: 'admin' });
      if (!admin || user.email?.toLowerCase() !== 'rjyarik@gmail.com') return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    let jobId: string | null = null;
    let action = "list";
    let limit = 10;

    if (req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      jobId = body?.jobId || null;
      action = body?.action || (jobId ? "get" : "list");
      limit = Math.min(50, Math.max(1, Number(body?.limit) || 10));
    } else {
      const url = new URL(req.url);
      jobId = url.searchParams.get("jobId");
      action = url.searchParams.get("action") || (jobId ? "get" : "list");
      limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 10));
    }

    if (action === "get" && jobId) {
      const { data, error } = await supabase
        .from("warm_cache_jobs")
        .select("*")
        .eq("id", jobId)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        return new Response(JSON.stringify({ error: "job not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ job: data }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // list (default): most recent jobs + active first
    const { data: active } = await supabase
      .from("warm_cache_jobs")
      .select("*")
      .in("status", ["queued", "running"])
      .order("submitted_at", { ascending: false });
    const { data: recent } = await supabase
      .from("warm_cache_jobs")
      .select("*")
      .in("status", ["done", "failed"])
      .order("submitted_at", { ascending: false })
      .limit(limit);

    return new Response(
      JSON.stringify({
        active: active || [],
        recent: recent || [],
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    console.error("[warm-cache-status] error:", e);
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
