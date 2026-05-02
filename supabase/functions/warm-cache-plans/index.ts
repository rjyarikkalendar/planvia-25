// Warm the place cache by generating AI trip plans for top tourist cities.
// Persists job progress to public.warm_cache_jobs so the admin UI survives
// edge-function worker recycling. UI polls public.warm_cache_jobs (or our
// warm-cache-status edge function) instead of in-memory state.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";
import { TOP_TOURIST_CITIES_BY_COUNTRY } from "../_shared/topTouristCities.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TOP_TOURIST_COUNTRIES: string[] = [
  "FR", "ES", "US", "CN", "IT", "TR", "MX", "DE", "TH", "GB",
  "AT", "JP", "GR", "MY", "PT", "NL", "HK", "SA", "HU", "CA",
  "PL", "CZ", "RU", "KR", "EG", "AE", "MA", "ID", "IE", "BE",
  "CH", "SE", "DK", "NO", "FI", "AU", "NZ", "IL", "SG", "VN",
  "IN", "AR", "BR", "CL", "PE", "ZA", "KE", "PH", "HR", "IS",
];

const DEFAULT_FILTERS = {
  duration: ["week"],
  activities: ["culture", "food", "nature", "shopping", "entertainment", "family"],
  budget: ["medium"],
  travelStyle: ["balanced"],
};

const DAYS_PER_PLAN = 7;
const HEARTBEAT_STALE_MS = 5 * 60 * 1000;
const MAX_CITIES_PER_INVOCATION = 3;
const INVOCATION_BUDGET_MS = 2.5 * 60 * 1000;

// Single-flight per worker (cheap guard; DB is source of truth across workers).
let RUNNING_JOB_ID: string | null = null;

interface CityRef { countryCode: string; city: string; country: string }
interface CompletedEntry {
  countryCode: string;
  city: string;
  status: "done" | "error";
  planId?: string;
  error?: string;
  finishedAt: string;
}

async function pickCitiesForCountries(
  supabase: ReturnType<typeof createClient>,
  countries: string[],
  mode: "top-tourist" | "top-tourist-1",
): Promise<CityRef[]> {
  const result: CityRef[] = [];
  const { data: countryRows } = await supabase
    .from("geo_countries")
    .select("code, name")
    .in("code", countries);
  const nameByCode = new Map<string, string>(
    (countryRows || []).map((r: any) => [r.code, r.name]),
  );

  for (const code of countries) {
    const country = nameByCode.get(code) || code;
    const wanted = TOP_TOURIST_CITIES_BY_COUNTRY[code];
    if (!wanted) continue;
    const cityList = mode === "top-tourist-1" ? [wanted[0]] : wanted;
    const { data: cityRows } = await supabase
      .from("geo_cities")
      .select("name")
      .eq("country_code", code)
      .in("name", cityList);
    const found = new Set((cityRows || []).map((r: any) => r.name));
    for (const cityName of cityList) {
      if (found.has(cityName)) {
        result.push({ countryCode: code, city: cityName, country });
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
  cities: CityRef[],
  supabaseUrl: string,
  serviceRoleKey: string,
) {
  const supabase = createClient(supabaseUrl, serviceRoleKey);
  RUNNING_JOB_ID = jobId;
  const invocationStartedAt = Date.now();
  console.log(`[warm-cache] running job ${jobId} with ${cities.length} cities`);

  const { data: jobRow, error: jobErr } = await supabase
    .from("warm_cache_jobs")
    .select("completed, completed_count, failed_count, started_at, status")
    .eq("id", jobId)
    .maybeSingle();
  if (jobErr) throw jobErr;
  if (!jobRow || ["done", "failed"].includes(jobRow.status)) {
    console.log(`[warm-cache] job ${jobId} is no longer runnable`);
    return;
  }

  await supabase
    .from("warm_cache_jobs")
    .update({ status: "running", started_at: jobRow.started_at || new Date().toISOString(), last_heartbeat: new Date().toISOString(), error: null })
    .eq("id", jobId);

  const completed: CompletedEntry[] = Array.isArray(jobRow.completed) ? jobRow.completed as CompletedEntry[] : [];
  let okCount = Number(jobRow.completed_count || completed.filter((c) => c.status === "done").length);
  let failCount = Number(jobRow.failed_count || completed.filter((c) => c.status === "error").length);
  const completedKeys = new Set(completed.map((c) => `${c.countryCode}/${c.city}`));
  let processedThisInvocation = 0;

  try {
    for (const cp of cities) {
      if (completedKeys.has(`${cp.countryCode}/${cp.city}`)) continue;
      if (processedThisInvocation >= MAX_CITIES_PER_INVOCATION || Date.now() - invocationStartedAt > INVOCATION_BUDGET_MS) break;

      // Heartbeat + current city
      await supabase
        .from("warm_cache_jobs")
        .update({ current_city: `${cp.countryCode}/${cp.city}`, last_heartbeat: new Date().toISOString() })
        .eq("id", jobId);

      let entry: CompletedEntry;
      try {
        const { planId } = await warmOneCity(supabaseUrl, serviceRoleKey, cp.city, cp.countryCode);
        entry = {
          countryCode: cp.countryCode,
          city: cp.city,
          status: "done",
          planId,
          finishedAt: new Date().toISOString(),
        };
        okCount++;
        console.log(`[warm-cache] ✓ ${cp.countryCode}/${cp.city}: plan=${planId}`);
      } catch (e: any) {
        entry = {
          countryCode: cp.countryCode,
          city: cp.city,
          status: "error",
          error: String(e?.message || e).slice(0, 500),
          finishedAt: new Date().toISOString(),
        };
        failCount++;
        console.warn(`[warm-cache] ✗ ${cp.countryCode}/${cp.city}: ${entry.error}`);
      }
      completed.push(entry);
      completedKeys.add(`${cp.countryCode}/${cp.city}`);
      processedThisInvocation++;

      // Persist progress after each city
      await supabase
        .from("warm_cache_jobs")
        .update({
          completed,
          completed_count: okCount,
          failed_count: failCount,
          last_heartbeat: new Date().toISOString(),
        })
        .eq("id", jobId);

      // Small pause between cities (rate-limit Google + post-work breathing room)
      await new Promise((r) => setTimeout(r, 2000));
    }

    const remaining = cities.length - completedKeys.size;
    if (remaining > 0) {
      await supabase
        .from("warm_cache_jobs")
        .update({
          status: "queued",
          current_city: null,
          last_heartbeat: new Date().toISOString(),
        })
        .eq("id", jobId);
      console.log(`[warm-cache] job ${jobId}: ${remaining} cities left, scheduling next batch`);
      scheduleContinuation(jobId, supabaseUrl, serviceRoleKey);
      return;
    }

    await supabase
      .from("warm_cache_jobs")
      .update({
        status: "done",
        finished_at: new Date().toISOString(),
        current_city: null,
        last_heartbeat: new Date().toISOString(),
      })
      .eq("id", jobId);
    console.log(`[warm-cache] job ${jobId} finished: ${okCount} ok, ${failCount} failed`);
  } catch (e: any) {
    console.error(`[warm-cache] job ${jobId} crashed:`, e);
    await supabase
      .from("warm_cache_jobs")
      .update({
        status: "failed",
        finished_at: new Date().toISOString(),
        error: String(e?.message || e).slice(0, 1000),
      })
      .eq("id", jobId);
  } finally {
    if (RUNNING_JOB_ID === jobId) RUNNING_JOB_ID = null;
  }
}

function scheduleContinuation(jobId: string, supabaseUrl: string, serviceRoleKey: string) {
  const next = fetch(`${supabaseUrl}/functions/v1/warm-cache-plans`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceRoleKey}` },
    body: JSON.stringify({ action: "resume", jobId }),
  }).catch((e) => console.warn(`[warm-cache] failed to schedule continuation for ${jobId}:`, e));

  // @ts-ignore EdgeRuntime is provided by Supabase
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime.waitUntil) EdgeRuntime.waitUntil(next);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const supabase = createClient(supabaseUrl, serviceRoleKey);

  try {
    const body = await req.json().catch(() => ({}));
    const action = body?.action ?? "start";

    // ---- AUTH GUARD (Stage 3.3) ----
    // Mutating actions (start/resume/stop) must be triggered by an admin only.
    // A misclick from any anon user could burn $50+ in Google API credits.
    // Allow read-only "status" without auth so the admin UI can poll progress.
    const MUTATING = new Set(["start", "resume", "stop"]);
    if (MUTATING.has(action)) {
      const adminEmailsRaw = Deno.env.get("ADMIN_EMAILS") || "";
      const adminEmails = adminEmailsRaw.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
      const authHeader = req.headers.get("Authorization") || "";
      const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
      // Service-role token always passes (cron / internal callers).
      let isAdmin = token === serviceRoleKey;
      if (!isAdmin && token) {
        const { data: { user } } = await supabase.auth.getUser(token);
        const email = user?.email?.toLowerCase();
        if (email && adminEmails.includes(email)) isAdmin = true;
      }
      if (!isAdmin) {
        return new Response(
          JSON.stringify({ error: "Forbidden: warm-cache requires admin auth (ADMIN_EMAILS allowlist)" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
    }


    // ---- status (for backwards compat: read directly from DB) ----
    if (action === "status") {
      const jobId = body?.jobId;
      if (jobId) {
        const { data } = await supabase
          .from("warm_cache_jobs")
          .select("*")
          .eq("id", jobId)
          .maybeSingle();
        if (!data) {
          return new Response(JSON.stringify({ error: "job not found" }), {
            status: 404,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            jobId: data.id,
            done: data.status === "done" || data.status === "failed",
            status: data.status,
            total: data.total_plans,
            completed: data.completed_count + data.failed_count,
            okCount: data.completed_count,
            failedCount: data.failed_count,
            currentCity: data.current_city,
            cities: data.completed,
            startedAt: data.started_at,
            finishedAt: data.finished_at,
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
      // List all recent jobs
      const { data } = await supabase
        .from("warm_cache_jobs")
        .select("*")
        .order("submitted_at", { ascending: false })
        .limit(20);
      return new Response(JSON.stringify({ jobs: data || [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "resume") {
      const jobId = body?.jobId;
      if (!jobId) {
        return new Response(JSON.stringify({ error: "jobId is required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: job, error } = await supabase
        .from("warm_cache_jobs")
        .select("id, status, cities")
        .eq("id", jobId)
        .maybeSingle();
      if (error) throw error;
      if (!job) {
        return new Response(JSON.stringify({ error: "job not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (["done", "failed"].includes(job.status)) {
        return new Response(JSON.stringify({ jobId, status: job.status }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // @ts-ignore EdgeRuntime is provided by Supabase
      EdgeRuntime.waitUntil(runJob(jobId, job.cities as CityRef[], supabaseUrl, serviceRoleKey));
      return new Response(JSON.stringify({ jobId, resumed: true }), {
        status: 202,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "stop") {
      const jobId = body?.jobId;
      if (!jobId) {
        return new Response(JSON.stringify({ error: "jobId is required" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { error } = await supabase
        .from("warm_cache_jobs")
        .update({
          status: "failed",
          finished_at: new Date().toISOString(),
          current_city: null,
          last_heartbeat: new Date().toISOString(),
          error: "Manually stopped by admin",
        })
        .eq("id", jobId)
        .in("status", ["queued", "running"]);
      if (error) throw error;
      return new Response(JSON.stringify({ jobId, stopped: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- start ----
    // DB-level single-flight: refuse if a job is currently running with fresh heartbeat.
    const { data: liveJobs } = await supabase
      .from("warm_cache_jobs")
      .select("id, status, last_heartbeat, completed_count, failed_count, total_plans")
      .in("status", ["queued", "running"])
      .order("submitted_at", { ascending: false });

    const live = (liveJobs || []).find((j: any) => {
      const hb = j.last_heartbeat ? new Date(j.last_heartbeat).getTime() : 0;
      return Date.now() - hb < HEARTBEAT_STALE_MS;
    });
    if (live) {
      return new Response(
        JSON.stringify({
          jobId: live.id,
          alreadyRunning: true,
          completed: live.completed_count + live.failed_count,
          total: live.total_plans,
          message: "A warm-cache job is already running (DB heartbeat fresh).",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Mark stale "running" jobs as failed so they don't block forever.
    for (const j of liveJobs || []) {
      const hb = j.last_heartbeat ? new Date(j.last_heartbeat).getTime() : 0;
      if (Date.now() - hb >= HEARTBEAT_STALE_MS) {
        await supabase
          .from("warm_cache_jobs")
          .update({
            status: "failed",
            finished_at: new Date().toISOString(),
            error: "Worker heartbeat stale (>5min) — likely worker recycled mid-run",
          })
          .eq("id", j.id);
      }
    }

    const requested: string[] = Array.isArray(body?.countries) && body.countries.length > 0
      ? body.countries.map((c: string) => String(c).toUpperCase())
      : TOP_TOURIST_COUNTRIES;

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

    // Skip cities that have been warmed in the last hour (to make restart cheap).
    const skipRecent = body?.skipRecent === true;
    let citiesToRun = cities;
    if (skipRecent) {
      const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { data: recent } = await supabase
        .from("trip_plans")
        .select("location, location_region")
        .gte("created_at", since)
        .eq("generation_status", "done");
      const recentSet = new Set<string>();
      for (const r of recent || []) {
        const loc: any = (r as any).location;
        const c = loc?.city || (r as any).location_region;
        if (c) recentSet.add(c.toLowerCase());
      }
      citiesToRun = cities.filter((c) => !recentSet.has(c.city.toLowerCase()));
      console.log(`[warm-cache] skipRecent: filtered ${cities.length - citiesToRun.length} already-warmed cities`);
    }

    const { data: inserted, error: insertErr } = await supabase
      .from("warm_cache_jobs")
      .insert({
        mode,
        days_per_plan: DAYS_PER_PLAN,
        total_plans: citiesToRun.length,
        cities: citiesToRun,
        filters: DEFAULT_FILTERS,
        status: "queued",
      })
      .select()
      .single();
    if (insertErr || !inserted) {
      throw new Error(`Failed to create job row: ${insertErr?.message}`);
    }
    const jobId = inserted.id as string;

    // @ts-ignore EdgeRuntime is provided by Supabase
    EdgeRuntime.waitUntil(runJob(jobId, citiesToRun, supabaseUrl, serviceRoleKey));

    return new Response(
      JSON.stringify({
        jobId,
        queued: citiesToRun.length,
        cities: citiesToRun.map((c) => `${c.countryCode}/${c.city}`),
        message: `Started warming cache for ${citiesToRun.length} cities. Progress persisted to warm_cache_jobs.`,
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
