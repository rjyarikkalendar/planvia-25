
import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error("Supabase config missing");
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // TEMPORARY plans are session-bound drafts. Delete when no activity for 24h.
    // NOTE: only trip_plans + trip_plan_places are deleted; places rows are kept
    // as a shared cache/buffer for future plans.
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: expiredPlans, error: fetchError } = await supabase
      .from("trip_plans")
      .select("id")
      .eq("access", "TEMPORARY")
      .lt("updated_at", cutoff);

    if (fetchError) throw fetchError;


    if (!expiredPlans || expiredPlans.length === 0) {
      console.log("[cleanup] No expired plans found");
      return new Response(
        JSON.stringify({ success: true, deleted: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const planIds = expiredPlans.map(p => p.id);
    console.log(`[cleanup] Found ${planIds.length} expired plans to delete`);

    // Delete trip_plan_places first
    const { error: placesError } = await supabase
      .from("trip_plan_places")
      .delete()
      .in("trip_plan_id", planIds);

    if (placesError) {
      console.error("[cleanup] Error deleting places:", placesError);
    }

    // Delete the plans
    const { error: plansError } = await supabase
      .from("trip_plans")
      .delete()
      .in("id", planIds);

    if (plansError) throw plansError;

    console.log(`[cleanup] Successfully deleted ${planIds.length} expired plans`);

    return new Response(
      JSON.stringify({ success: true, deleted: planIds.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("[cleanup] Error:", error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
