// Search popular destinations (cities + countries) for the AI Planner combobox.
// Returns a small ranked list — used by the frontend Destination Combobox.
//
// POST { q?: string; lang?: 'en'|'ru'|'es'; limit?: number }
//   - empty q → top-N popular cities (chips for empty state)
//   - q (≥1 char) → fuzzy search across name, multilingual, aliases (popular only)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface CityHit {
  type: "city";
  id: number;
  name: string;
  localized_name: string;
  country_code: string;
  country_name: string;
  popularity_rank: number | null;
}

interface CountryHit {
  type: "country";
  code: string;
  name: string;
  localized_name: string;
  continent_code: string;
  popularity_rank: number | null;
}

const localized = (
  row: { name: string; multilingual: Record<string, string> | null },
  lang: string,
): string => {
  return row.multilingual?.[lang] || row.name;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
  const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);

  let body: { q?: string; lang?: string; limit?: number } = {};
  try {
    body = await req.json();
  } catch {
    /* empty body OK */
  }

  const q = (body.q || "").trim();
  const lang = (body.lang || "en").toLowerCase();
  const limit = Math.min(Math.max(body.limit || 8, 1), 20);

  // --- Empty state: top-N popular cities globally ---
  if (q.length === 0) {
    const { data: cities, error } = await supabase
      .from("geo_cities")
      .select("id, name, country_code, multilingual, popularity_rank")
      .eq("is_popular", true)
      .eq("popularity_rank", 1) // top city per country
      .order("country_code")
      .limit(limit);

    if (error) {
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const countryCodes = [...new Set((cities || []).map((c) => c.country_code))];
    const { data: countries } = await supabase
      .from("geo_countries")
      .select("code, name, multilingual")
      .in("code", countryCodes);
    const cMap = new Map((countries || []).map((c) => [c.code, c]));

    const hits: CityHit[] = (cities || []).map((c) => ({
      type: "city",
      id: c.id,
      name: c.name,
      localized_name: localized(c, lang),
      country_code: c.country_code,
      country_name: cMap.has(c.country_code)
        ? localized(cMap.get(c.country_code)!, lang)
        : c.country_code,
      popularity_rank: c.popularity_rank,
    }));

    return new Response(
      JSON.stringify({ cities: hits, countries: [] }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  // --- Search across cities and countries ---
  // Build OR-conditions: name ILIKE, multilingual->>en/ru/es ILIKE, aliases array contains.
  const safeQ = q.replace(/[%,]/g, "");
  const pattern = `%${safeQ}%`;
  const orFilter = [
    `name.ilike.${pattern}`,
    `multilingual->>en.ilike.${pattern}`,
    `multilingual->>ru.ilike.${pattern}`,
    `multilingual->>es.ilike.${pattern}`,
    `aliases.cs.{${safeQ}}`, // exact alias match (case-sensitive)
  ].join(",");

  // Cities (popular only)
  const { data: rawCities, error: cErr } = await supabase
    .from("geo_cities")
    .select("id, name, country_code, multilingual, aliases, popularity_rank")
    .eq("is_popular", true)
    .or(orFilter)
    .order("popularity_rank", { ascending: true, nullsFirst: false })
    .limit(limit);

  if (cErr) {
    console.error("[search-destinations] cities error", cErr);
  }

  // Fill the rest from the full catalogue (all synced cities), biggest first.
  let allCities = rawCities || [];
  if (allCities.length < limit) {
    const { data: more, error: mErr } = await supabase
      .from("geo_cities")
      .select("id, name, country_code, multilingual, aliases, popularity_rank, population")
      .eq("is_popular", false)
      .or(orFilter)
      .limit(200);
    if (mErr) console.error("[search-destinations] full catalogue error", mErr);
    const lowered = safeQ.toLowerCase();
    const extra = (more || [])
      .map((c) => {
        const names = [c.name, ...Object.values(c.multilingual || {})].map((n) => String(n).toLowerCase());
        const starts = names.some((n) => n.startsWith(lowered)) ? 1 : 0;
        return { c, starts, pop: Number(c.population) || 0 };
      })
      .sort((a, b) => b.starts - a.starts || b.pop - a.pop)
      .slice(0, limit - allCities.length)
      .map((x) => x.c);
    allCities = [...allCities, ...extra];
  }

  // Countries (all synced countries, popular first)
  const { data: rawCountries, error: coErr } = await supabase
    .from("geo_countries")
    .select("code, name, continent_code, multilingual, aliases, popularity_rank")
    .or(orFilter)
    .order("popularity_rank", { ascending: true, nullsFirst: false })
    .limit(3);

  if (coErr) {
    console.error("[search-destinations] countries error", coErr);
  }

  const countryCodes = [
    ...new Set(allCities.map((c) => c.country_code)),
  ];
  const { data: countriesForCities } = await supabase
    .from("geo_countries")
    .select("code, name, multilingual")
    .in("code", countryCodes);
  const cMap = new Map((countriesForCities || []).map((c) => [c.code, c]));

  const cityHits: CityHit[] = allCities.map((c) => ({
    type: "city",
    id: c.id,
    name: c.name,
    localized_name: localized(c, lang),
    country_code: c.country_code,
    country_name: cMap.has(c.country_code)
      ? localized(cMap.get(c.country_code)!, lang)
      : c.country_code,
    popularity_rank: c.popularity_rank,
  }));

  const countryHits: CountryHit[] = (rawCountries || []).map((c) => ({
    type: "country",
    code: c.code,
    name: c.name,
    localized_name: localized(c, lang),
    continent_code: c.continent_code,
    popularity_rank: c.popularity_rank,
  }));

  return new Response(
    JSON.stringify({ cities: cityHits, countries: countryHits }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
