// api-banners.ts
// Edge Function for banners
import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS"
};

function withCors(body: string | null, init: ResponseInit = {}) {
  const headers = new Headers(init.headers || {});
  for (const [k, v] of Object.entries(corsHeaders)) {
    if (!headers.has(k)) headers.set(k, v);
  }
  return new Response(body, {
    ...init,
    headers
  });
}

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return withCors(null, { status: 204 });
  }

  const supabase = createClient(supabaseUrl!, supabaseServiceRoleKey!, {
    auth: { persistSession: false }
  });

  const url = new URL(req.url);
  const sp = url.searchParams;

  try {
    // GET - fetch banners
    if (req.method === "GET") {
      const objectTypes = sp.get("objectTypes")?.trim()?.toLowerCase() || "all";
      
      console.log(`[api-banners] Fetching banners with objectTypes: ${objectTypes}`);

      let query = supabase
        .from("banners")
        .select("*")
        .order("index", { ascending: true });

      // Filter by object types if not "all"
      if (objectTypes !== "all") {
        const types = objectTypes.split(",").map((t: string) => t.trim());
        query = query.in("object_type", types);
      }

      const { data: banners, error: bannersErr } = await query;

      if (bannersErr) {
        console.error(`[api-banners] Error fetching banners:`, bannersErr);
        return withCors(
          JSON.stringify({ error: bannersErr.message }),
          { status: 500, headers: { "Content-Type": "application/json" } }
        );
      }

      console.log(`[api-banners] Found ${banners?.length || 0} banners`);

      // Format response according to specification
      const formattedBanners = (banners || []).map((banner: any) => ({
        id: banner.id,
        type: banner.type,
        objectType: banner.object_type,
        title: banner.title,
        description: banner.description,
        button: banner.button || undefined,
        index: banner.index,
        image: banner.image,
        url: banner.link_url || undefined,
        object: {
          id: banner.object_id ?? banner.id,
          type: banner.object_type,
          url: banner.link_url || undefined
        }
      }));

      return withCors(
        JSON.stringify(formattedBanners),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    // Method not allowed
    return withCors(
      JSON.stringify({ error: "Method not allowed" }),
      { status: 405, headers: { "Content-Type": "application/json" } }
    );
  } catch (e) {
    console.error(`[api-banners] Unexpected error:`, e);
    return withCors(
      JSON.stringify({ error: String(e) }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
});
