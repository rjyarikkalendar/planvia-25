// Warm the place cache by generating AI trip plans for the top-1 city of each
// of the top-50 tourist countries. Each plan is 5 days with all activity buckets,
// so the post-work (enrichment + Google Places) populates `places` rows for
// future cache hits in `dbCacheBuilder`.
//
// Single-flight: at most one warming job per worker. Background via EdgeRuntime.waitUntil.
// Returns 202 immediately with a jobId. Poll with action='status'.
//
// Each city gets cacheSeed=0 (variator rotation activates only when end-users request seed>0).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";
import { TOP_TOURIST_CITIES_BY_COUNTRY } from "../_shared/topTouristCities.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Same top-50 list as bulk-sync-cities. ISO 3166-1 alpha-2.
const TOP_TOURIST_COUNTRIES: string[] = [
  "FR", "ES", "US", "CN", "IT", "TR", "MX", "DE", "TH", "GB",
  "AT", "JP", "GR", "MY", "PT", "NL", "HK", "SA", "HU", "CA",
  "PL", "CZ", "RU", "KR", "EG", "AE", "MA", "ID", "IE", "BE",
  "CH", "SE", "DK", "NO", "FI", "AU", "NZ", "IL", "SG", "VN",
  "IN", "AR", "BR", "CL", "PE", "ZA", "KE", "PH", "HR", "IS",
];

// Default warming params: 5 days, all activity buckets — matches user choice.
const DEFAULT_FILTERS = {
  duration: ["week"], // ai-trip-planner reads getDurationInDays — "week" → 5-7
  activities: ["culture", "food", "nature", "shopping", "entertainment", "family"],
  budget: ["medium"],
  travelStyle: ["balanced"],
};

type JobStatus = "queued" | "running" | "done" | "error";
interface CityProgress {
  countryCode: string;
  city: string;
  status: JobStatus;
  planId?: string;
  error?: string;
  startedAt?: number;
  finishedAt?: number;
}
const jobs = new Map<string, {
  startedAt: number;
  cities: CityProgress[];
  done: boolean;
}>();
let RUNNING_JOB_ID: string | null = null;

async function pickCitiesForCountries(
  supabase: ReturnType<typeof createClient>,
  countries: string[],
  mode: "top-tourist" | "top-population",
): Promise<Array<{ countryCode: string; city: string; country: string }>> {
  const result: Array<{ countryCode: string; city: string; country: string }> = [];
  const { data: countryRows } = await supabase
    .from("geo_countries")
    .select("code, name")
    .in("code", countries);
  const nameByCode = new Map<string, string>(
    (countryRows || []).map((r: any) => [r.code, r.name]),
  );

  for (const code of countries) {
    const country = nameByCode.get(code) || code;

    if (mode === "top-tourist") {
      // Use curated whitelist; verify each city exists in geo_cities (skip with warning if not).
      const wanted = TOP_TOURIST_CITIES_BY_COUNTRY[code];
      if (!wanted) {
        console.warn(`[warm-cache] no curated tourist cities for ${code}, skipping`);
        continue;
      }
      const { data: cityRows } = await supabase
        .from("geo_cities")
        .select("name")
        .eq("country_code", code)
        .in("name", wanted);
      const found = new Set((cityRows || []).map((r: any) => r.name));
      for (const cityName of wanted) {
        if (found.has(cityName)) {
          result.push({ countryCode: code, city: cityName, country });
        } else {
          console.warn(`[warm-cache] city not in geo_cities: ${code}/${cityName} (will be skipped)`);
        }
      }
    } else {
      // Top-1 by population (legacy behaviour).
      const { data: cityRows } = await supabase
        .from("geo_cities")
        .select("name, population")
        .eq("country_code", code)
        .order("population", { ascending: false, nullsFirst: false })
        .limit(1);
      if (cityRows && cityRows[0]?.name) {
        result.push({ countryCode: code, city: cityRows[0].name, country });
      }
    }
  }
  return result;
}

async function warmOneCity(
  supabaseUrl: string,
  serviceRoleKey: string,
  city: string,
  country: string,
): Promise<{ planId: string }> {
  // Call ai-trip-planner with cacheSeed=0 for the canonical plan.
  const res = await fetch(`${supabaseUrl}/functions/v1/ai-trip-planner`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${serviceRoleKey}`,
    },
    body: JSON.stringify({
      filters: DEFAULT_FILTERS,
      aiModel: "openai",
      language: "en",
      userId: null,
      location: { type: "city", city, country },
      locationType: "city",
      locationRadiusKm: 30,
      existingPlaceNames: [],
      cacheSeed: 0,
    }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`ai-trip-planner [${res.status}]: ${txt.slice(0, 200)}`);
  }
  const data = await res.json();
  if (!data?.success) {
    throw new Error(data?.error || "ai-trip-planner returned success=false");
  }
  return { planId: data?.tripPlanId || data?.tripPlan?.id || "unknown" };
}

async function runJob(
  jobId: string,
  supabaseUrl: string,
  serviceRoleKey: string,
) {
  const job = jobs.get(jobId)!;
  RUNNING_JOB_ID = jobId;
  console.log(`[warm-cache] starting job ${jobId} with ${job.cities.length} cities`);
  try {
    for (const cp of job.cities) {
      cp.status = "running";
      cp.startedAt = Date.now();
      try {
        const { planId } = await warmOneCity(supabaseUrl, serviceRoleKey, cp.city, cp.countryCode);
        cp.planId = planId;
        cp.status = "done";
        cp.finishedAt = Date.now();
        console.log(`[warm-cache] ✓ ${cp.countryCode}/${cp.city}: plan=${planId}`);
      } catch (e: any) {
        cp.status = "error";
        cp.error = e.message;
        cp.finishedAt = Date.now();
        console.warn(`[warm-cache] ✗ ${cp.countryCode}/${cp.city}: ${e.message}`);
      }
      // Pause to let post-work (enrichment) settle and avoid rate-limiting Google.
      await new Promise((r) => setTimeout(r, 2000));
    }
    job.done = true;
    const ok = job.cities.filter((c) => c.status === "done").length;
    const fail = job.cities.filter((c) => c.status === "error").length;
    console.log(`[warm-cache] job ${jobId} finished: ${ok} ok, ${fail} failed`);
  } finally {
    if (RUNNING_JOB_ID === jobId) RUNNING_JOB_ID = null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  try {
    const body = await req.json().catch(() => ({}));
    const action = body?.action ?? "start";

    if (action === "status") {
      const jobId = body?.jobId;
      if (!jobId) {
        const all = Array.from(jobs.entries()).map(([id, j]) => ({
          jobId: id,
          startedAt: j.startedAt,
          done: j.done,
          total: j.cities.length,
          completed: j.cities.filter((c) => c.status === "done" || c.status === "error").length,
        }));
        return new Response(JSON.stringify({ jobs: all, runningJobId: RUNNING_JOB_ID }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const job = jobs.get(jobId);
      if (!job) {
        return new Response(JSON.stringify({ error: "job not found (worker may have been recycled)" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const completed = job.cities.filter((c) => c.status === "done" || c.status === "error").length;
      return new Response(
        JSON.stringify({
          jobId,
          done: job.done,
          total: job.cities.length,
          completed,
          cities: job.cities,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ---- start ----
    // Single-flight guard.
    if (RUNNING_JOB_ID) {
      const running = jobs.get(RUNNING_JOB_ID);
      const completed = running?.cities.filter((c) => c.status === "done" || c.status === "error").length ?? 0;
      console.log(`[warm-cache] refusing new start, job ${RUNNING_JOB_ID} still running (${completed}/${running?.cities.length})`);
      return new Response(
        JSON.stringify({
          jobId: RUNNING_JOB_ID,
          alreadyRunning: true,
          completed,
          total: running?.cities.length ?? 0,
          message: "A warm-cache job is already running on this worker. Returning existing jobId.",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const requested: string[] = Array.isArray(body?.countries) && body.countries.length > 0
      ? body.countries.map((c: string) => String(c).toUpperCase())
      : TOP_TOURIST_COUNTRIES;

    // mode: "top-tourist" (curated whitelist top-2, ~100 cities) | "top-tourist-1" (top-1 only, ~50 cities)
    const mode: "top-tourist" | "top-tourist-1" = body?.mode === "top-tourist-1"
      ? "top-tourist-1"
      : "top-tourist";

    const cities = await pickCitiesForCountries(supabase, requested, mode);
    if (cities.length === 0) {
      return new Response(
        JSON.stringify({
          error: "No cities found. Run bulk-sync-cities first to populate geo_cities.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const jobId = `warm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    jobs.set(jobId, {
      startedAt: Date.now(),
      done: false,
      cities: cities.map((c) => ({
        countryCode: c.countryCode,
        city: c.city,
        status: "queued" as JobStatus,
      })),
    });

    // @ts-ignore EdgeRuntime is provided by Supabase
    EdgeRuntime.waitUntil(runJob(jobId, supabaseUrl, serviceRoleKey));

    return new Response(
      JSON.stringify({
        jobId,
        queued: cities.length,
        cities: cities.map((c) => `${c.countryCode}/${c.city}`),
        message: `Started warming cache for ${cities.length} cities. ~30-60s per city.`,
      }),
      {
        status: 202,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (e: any) {
    console.error("[warm-cache] error:", e);
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
