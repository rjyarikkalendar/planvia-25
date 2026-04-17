// Bulk-sync cities for the top-50 tourist countries.
// Iterates over a hardcoded list, calls sync-geodata one country at a time,
// runs in the background via EdgeRuntime.waitUntil so the HTTP response
// returns immediately. Progress is tracked in-memory for the current invocation
// and surfaced via logs (visible in the Supabase dashboard).
//
// Returns 202 Accepted with the queued list. Clients can poll progress by
// calling this function with action='status' or just watch the logs.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Top-50 tourist countries by international arrivals + sensible coverage.
// Codes are ISO 3166-1 alpha-2.
const TOP_TOURIST_COUNTRIES: string[] = [
  "FR", "ES", "US", "CN", "IT", "TR", "MX", "DE", "TH", "GB",
  "AT", "JP", "GR", "MY", "PT", "NL", "HK", "SA", "HU", "CA",
  "PL", "CZ", "RU", "KR", "EG", "AE", "MA", "ID", "IE", "BE",
  "CH", "SE", "DK", "NO", "FI", "AU", "NZ", "IL", "SG", "VN",
  "IN", "AR", "BR", "CL", "PE", "ZA", "KE", "PH", "HR", "IS",
];

// Simple in-process registry. Edge function instances are short-lived but
// background tasks share this map until the runtime evicts the worker.
type JobStatus = "queued" | "running" | "done" | "error";
interface CountryProgress {
  code: string;
  status: JobStatus;
  cityCount?: number;
  error?: string;
  startedAt?: number;
  finishedAt?: number;
}
const jobs = new Map<string, {
  startedAt: number;
  countries: CountryProgress[];
  done: boolean;
}>();

// Single-flight: at most one running job per worker instance.
let RUNNING_JOB_ID: string | null = null;

// Default cap on cities per country to avoid Oxilor pulling 14k+ cities
// (e.g. France has ~36k communes — useless for tourism). 1500 is plenty.
const DEFAULT_MAX_CITIES_PER_COUNTRY = 1500;

async function syncOneCountry(
  supabaseUrl: string,
  serviceRoleKey: string,
  code: string,
  language: string,
  maxCities: number,
): Promise<{ count: number }> {
  // Call sync-geodata with action=sync-cities for a single country.
  const res = await fetch(`${supabaseUrl}/functions/v1/sync-geodata`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${serviceRoleKey}`,
    },
    body: JSON.stringify({ action: "sync-cities", countryCode: code, language, maxCities }),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`sync-geodata for ${code} failed [${res.status}]: ${txt.slice(0, 200)}`);
  }
  const data = await res.json();
  return { count: Number(data?.count ?? 0) };
}

async function runJob(
  jobId: string,
  supabaseUrl: string,
  serviceRoleKey: string,
  countries: string[],
  language: string,
  maxCities: number,
) {
  const job = jobs.get(jobId)!;
  RUNNING_JOB_ID = jobId;
  console.log(`[bulk-sync-cities] starting job ${jobId} with ${countries.length} countries, maxCities=${maxCities}`);
  try {
    for (const cp of job.countries) {
      cp.status = "running";
      cp.startedAt = Date.now();
      try {
        const { count } = await syncOneCountry(supabaseUrl, serviceRoleKey, cp.code, language, maxCities);
        cp.cityCount = count;
        cp.status = "done";
        cp.finishedAt = Date.now();
        console.log(`[bulk-sync-cities] ✓ ${cp.code}: +${count} cities`);
      } catch (e: any) {
        cp.status = "error";
        cp.error = e.message;
        cp.finishedAt = Date.now();
        console.warn(`[bulk-sync-cities] ✗ ${cp.code}: ${e.message}`);
      }
      // Gentle pause to avoid hammering Oxilor.
      await new Promise((r) => setTimeout(r, 500));
    }
    job.done = true;
    const ok = job.countries.filter((c) => c.status === "done").length;
    const fail = job.countries.filter((c) => c.status === "error").length;
    console.log(`[bulk-sync-cities] job ${jobId} finished: ${ok} ok, ${fail} failed`);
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
    const language = body?.language ?? "en";

    // ---- status ----
    if (action === "status") {
      const jobId = body?.jobId;
      if (!jobId) {
        // List all jobs.
        const all = Array.from(jobs.entries()).map(([id, j]) => ({
          jobId: id,
          startedAt: j.startedAt,
          done: j.done,
          total: j.countries.length,
          completed: j.countries.filter((c) => c.status === "done" || c.status === "error").length,
        }));
        return new Response(JSON.stringify({ jobs: all }), {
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
      const completed = job.countries.filter((c) => c.status === "done" || c.status === "error").length;
      return new Response(
        JSON.stringify({
          jobId,
          done: job.done,
          total: job.countries.length,
          completed,
          countries: job.countries,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ---- start ----
    // Single-flight guard: refuse to start if a job is still running on this worker.
    if (RUNNING_JOB_ID) {
      const running = jobs.get(RUNNING_JOB_ID);
      const completed = running?.countries.filter((c) => c.status === "done" || c.status === "error").length ?? 0;
      console.log(`[bulk-sync-cities] refusing new start, job ${RUNNING_JOB_ID} still running (${completed}/${running?.countries.length})`);
      return new Response(
        JSON.stringify({
          jobId: RUNNING_JOB_ID,
          alreadyRunning: true,
          completed,
          total: running?.countries.length ?? 0,
          message: "A bulk sync is already running on this worker. Returning existing jobId.",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Verify which countries actually have 0 cities so we don't re-sync the
    // already-populated ones (RU, ES, AF, AE, AD).
    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const requested: string[] = Array.isArray(body?.countries) && body.countries.length > 0
      ? body.countries.map((c: string) => String(c).toUpperCase())
      : TOP_TOURIST_COUNTRIES;

    const { data: existing } = await supabase
      .from("geo_cities")
      .select("country_code")
      .in("country_code", requested);
    const haveCities = new Set<string>((existing || []).map((r: any) => r.country_code));
    const force = body?.force === true;
    const todo = force ? requested : requested.filter((c) => !haveCities.has(c));
    const maxCities = Number(body?.maxCities) > 0 ? Number(body.maxCities) : DEFAULT_MAX_CITIES_PER_COUNTRY;

    const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    jobs.set(jobId, {
      startedAt: Date.now(),
      done: false,
      countries: todo.map((code) => ({ code, status: "queued" as JobStatus })),
    });

    // Run in background — response returns immediately.
    // @ts-ignore EdgeRuntime is provided by Supabase
    EdgeRuntime.waitUntil(runJob(jobId, supabaseUrl, serviceRoleKey, todo, language, maxCities));

    return new Response(
      JSON.stringify({
        jobId,
        queued: todo.length,
        skipped: requested.length - todo.length,
        countries: todo,
        maxCities,
        message: `Started bulk sync for ${todo.length} countries (max ${maxCities} cities each). Poll with action='status' & jobId.`,
      }),
      {
        status: 202,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (e: any) {
    console.error("[bulk-sync-cities] error:", e);
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
