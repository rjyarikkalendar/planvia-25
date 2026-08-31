// Temporary diagnostic: checks whether SerpAPI and Google Places keys are usable.
// Returns only status text — never the key values.
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const out: Record<string, unknown> = {};

  const serpKey = Deno.env.get("SERPAPI_KEY");
  out.serpapi_key_present = !!serpKey;
  if (serpKey) {
    try {
      const r = await fetch(`https://serpapi.com/account.json?api_key=${serpKey}`);
      const j = await r.json().catch(() => ({}));
      out.serpapi_account = {
        status: r.status,
        plan: j.plan_name,
        total: j.searches_per_month,
        used: j.this_month_usage,
        left: j.total_searches_left,
        error: j.error,
      };
    } catch (e) {
      out.serpapi_account = { error: String(e) };
    }
    try {
      const r = await fetch(
        `https://serpapi.com/search.json?engine=google_maps&type=search&hl=en&q=${encodeURIComponent("Eiffel Tower Paris")}&api_key=${serpKey}`,
      );
      const j = await r.json().catch(() => ({}));
      out.serpapi_search = { status: r.status, error: j.error, hasPlace: !!(j.place_results || j.local_results?.[0]) };
    } catch (e) {
      out.serpapi_search = { error: String(e) };
    }
  }

  const gKey = Deno.env.get("GOOGLE_API_KEY") ?? Deno.env.get("GOOGLE_PLACES_API_KEY");
  out.google_key_present = !!gKey;
  if (gKey) {
    try {
      const r = await fetch(
        `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=Eiffel%20Tower&inputtype=textquery&fields=place_id&key=${gKey}`,
      );
      const j = await r.json().catch(() => ({}));
      out.google_findplace = { status: r.status, api_status: j.status, error_message: j.error_message };
    } catch (e) {
      out.google_findplace = { error: String(e) };
    }
  }

  return new Response(JSON.stringify(out, null, 2), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
