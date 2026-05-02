// Translate popular destinations (cities + countries) to RU/ES using Lovable AI Gateway.
// One-off admin script — fills multilingual.ru and multilingual.es for is_popular rows
// that don't already have them. Also generates 1-3 aliases per row for fuzzy search.
//
// POST { batch_size?: number = 50, kind?: 'cities'|'countries'|'both' = 'both' }
// Auth: must be admin (ADMIN_EMAILS).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;
const ADMIN_EMAILS = (Deno.env.get("ADMIN_EMAILS") || "").split(",").map((s) => s.trim().toLowerCase());

interface TranslationResult {
  index: number;
  ru: string;
  es: string;
  aliases: string[];
}

async function translateBatch(items: { en: string; country?: string }[]): Promise<TranslationResult[]> {
  const list = items
    .map((it, i) => `${i}. ${it.en}${it.country ? ` (in ${it.country})` : ""}`)
    .join("\n");

  const prompt = `Translate these place names to Russian (ru) and Spanish (es). Also add up to 3 well-known alternative spellings or nicknames in any language (e.g., NYC, Питер). Return ONLY a JSON array with objects {index, ru, es, aliases}.\n\n${list}`;

  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash",
      messages: [
        { role: "system", content: "You are a precise geographic translator. Return ONLY valid JSON, no prose." },
        { role: "user", content: prompt },
      ],
      response_format: { type: "json_object" },
    }),
  });

  if (!res.ok) {
    throw new Error(`AI gateway ${res.status}: ${await res.text()}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content || "{}";
  let parsed: any;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error(`AI returned invalid JSON: ${content.slice(0, 200)}`);
  }
  // Accept either { translations: [...] } or [...] directly
  const arr = Array.isArray(parsed) ? parsed : parsed.translations || parsed.results || parsed.data || [];
  if (!Array.isArray(arr)) throw new Error(`AI response has no array: ${JSON.stringify(parsed).slice(0, 200)}`);
  return arr.filter((x: any) => typeof x?.index === "number" && x?.ru && x?.es);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

  // Admin check (skipped if a shared secret token is provided)
  const sharedToken = req.headers.get("x-admin-token") || "";
  const expectedToken = Deno.env.get("ADMIN_TASK_TOKEN") || "";
  const hasSharedToken = expectedToken && sharedToken === expectedToken;
  if (!hasSharedToken) {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData?.user) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const email = (userData.user.email || "").toLowerCase();
    if (!ADMIN_EMAILS.includes(email)) {
      return new Response(JSON.stringify({ error: "forbidden" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
  }

  let body: any = {};
  try { body = await req.json(); } catch { /* ok */ }
  const batchSize = Math.min(Math.max(body.batch_size || 30, 5), 50);
  const kind = body.kind || "both";

  const stats = { cities_updated: 0, countries_updated: 0, errors: [] as string[] };

  // --- Countries ---
  if (kind === "countries" || kind === "both") {
    const { data: countries } = await supabase
      .from("geo_countries")
      .select("code, name, multilingual, aliases")
      .eq("is_popular", true);

    const todo = (countries || []).filter(
      (c) => !c.multilingual?.ru || !c.multilingual?.es,
    );
    console.log(`[translate] countries to update: ${todo.length}`);

    for (let i = 0; i < todo.length; i += batchSize) {
      const batch = todo.slice(i, i + batchSize);
      try {
        const translations = await translateBatch(batch.map((c) => ({ en: c.name })));
        for (const t of translations) {
          const c = batch[t.index];
          if (!c) continue;
          const newMl = { ...(c.multilingual || {}), en: c.name, ru: t.ru, es: t.es };
          const newAliases = [
            ...new Set([...(c.aliases || []), ...(t.aliases || [])].filter(Boolean)),
          ];
          const { error } = await supabase
            .from("geo_countries")
            .update({ multilingual: newMl, aliases: newAliases })
            .eq("code", c.code);
          if (error) stats.errors.push(`country ${c.code}: ${error.message}`);
          else stats.countries_updated++;
        }
      } catch (e) {
        stats.errors.push(`countries batch ${i}: ${(e as Error).message}`);
      }
    }
  }

  // --- Cities ---
  if (kind === "cities" || kind === "both") {
    const { data: cities } = await supabase
      .from("geo_cities")
      .select("id, name, country_code, multilingual, aliases")
      .eq("is_popular", true);

    const todo = (cities || []).filter(
      (c) => !c.multilingual?.ru || !c.multilingual?.es,
    );
    console.log(`[translate] cities to update: ${todo.length}`);

    // Pre-fetch country names for context
    const ccs = [...new Set(todo.map((c) => c.country_code))];
    const { data: ctyData } = await supabase
      .from("geo_countries")
      .select("code, name")
      .in("code", ccs);
    const ctyMap = new Map((ctyData || []).map((c) => [c.code, c.name]));

    for (let i = 0; i < todo.length; i += batchSize) {
      const batch = todo.slice(i, i + batchSize);
      try {
        const translations = await translateBatch(
          batch.map((c) => ({ en: c.name, country: ctyMap.get(c.country_code) })),
        );
        for (const t of translations) {
          const c = batch[t.index];
          if (!c) continue;
          const newMl = { ...(c.multilingual || {}), en: c.name, ru: t.ru, es: t.es };
          const newAliases = [
            ...new Set([...(c.aliases || []), ...(t.aliases || [])].filter(Boolean)),
          ];
          const { error } = await supabase
            .from("geo_cities")
            .update({ multilingual: newMl, aliases: newAliases })
            .eq("id", c.id);
          if (error) stats.errors.push(`city ${c.id}: ${error.message}`);
          else stats.cities_updated++;
        }
      } catch (e) {
        stats.errors.push(`cities batch ${i}: ${(e as Error).message}`);
      }
    }
  }

  return new Response(JSON.stringify(stats), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
