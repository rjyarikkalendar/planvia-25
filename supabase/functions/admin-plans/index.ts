import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { action, planId, photos, access, expires_at, limit } = await req.json();

    // Actions that don't require planId
    if (action === "fix_all_images") {
      return await fixAllExternalImages(supabase, limit || 20);
    }

    if (!planId) {
      return new Response(JSON.stringify({ error: "planId required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "set_cover") {
      const { error } = await supabase
        .from("trip_plans")
        .update({ photos })
        .eq("id", planId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "toggle_access") {
      const { error } = await supabase
        .from("trip_plans")
        .update({ access, expires_at: expires_at || null })
        .eq("id", planId);
      if (error) throw error;
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete") {
      // Delete trip_plan_places first
      const { error: placesErr } = await supabase
        .from("trip_plan_places")
        .delete()
        .eq("trip_plan_id", planId);
      if (placesErr) console.error("Error deleting places:", placesErr);

      const { error: planErr } = await supabase
        .from("trip_plans")
        .delete()
        .eq("id", planId);
      if (planErr) throw planErr;

      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "Unknown action" }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("[admin-plans] Error:", error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
