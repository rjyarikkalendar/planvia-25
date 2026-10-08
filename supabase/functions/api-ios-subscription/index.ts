import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { buildCatalog } from "../_shared/subscriptionCatalog.ts";

// GET /api-ios-subscription?lang=en — Plus catalog for the iOS app.
// Returns App Store product IDs; the app shows the localized price from StoreKit.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET") return new Response(JSON.stringify({ error: "method_not_allowed" }), { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  try {
    const lang = new URL(req.url).searchParams.get("lang");
    const data = await buildCatalog("ios", lang);
    return new Response(JSON.stringify(data), { headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "public, max-age=60" } });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: "internal" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
