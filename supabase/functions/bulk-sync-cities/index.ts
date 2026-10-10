// Bulk-sync cities for European countries only (continent_code = EU).
// Persists progress to public.bulk_sync_jobs so the live admin panel can read
// status reliably across edge worker instances (in-memory was lost on cold-starts).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};


type JobStatus = "queued" | "running" | "done" | "error";
interface CountryProgress {
  code: string;
  status: JobStatus;
  cityCount?: number;
  error?: string;
  startedAt?: number;
  finishedAt?: number;
}

const DEFAULT_MAX_CITIES_PER_COUNTRY = 50;
const EUROPE_LANGUAGES = ['en', 'ru', 'es'];

async function syncOneCountry(
  supabaseUrl: string,
  serviceRoleKey: string,
  code: string,
  language: string,
  maxCities: number,
): Promise<{ count: number }> {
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

async function persist(
  supabase: any,
  jobId: string,
  countries: CountryProgress[],
  currentCountry: string | null,
  done: boolean,
) {
  await supabase.from("bulk_sync_jobs").update({
    countries,
    current_country: currentCountry,
    done,
    finished_at: done ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  }).eq("id", jobId);
}

// Each invocation processes ONE (country, language) step, persists progress,
// then re-invokes itself with action "continue". This keeps every worker far
// below the edge wall-clock limit, so a long job can't silently die mid-way.
function fireContinue(supabaseUrl: string, serviceRoleKey: string, jobId: string) {
  const p = fetch(`${supabaseUrl}/functions/v1/bulk-sync-cities`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${serviceRoleKey}` },
    body: JSON.stringify({ action: "continue", jobId }),
  }).then((r) => r.text()).catch((e) => console.error(`[bulk-sync-cities] continue dispatch failed`, e));
  // @ts-ignore EdgeRuntime is provided by Supabase
  EdgeRuntime.waitUntil(p);
}

async function runStep(jobId: string, supabaseUrl: string, serviceRoleKey: string) {
  const supabase = createClient(supabaseUrl, serviceRoleKey);
  const { data: row } = await supabase.from("bulk_sync_jobs").select("*").eq("id", jobId).maybeSingle();
  if (!row || row.done) return;
  const countries = (row.countries || []) as (CountryProgress & { langIndex?: number })[];
  const language: string = row.language || "en";
  const maxCities: number = row.max_cities ?? DEFAULT_MAX_CITIES_PER_COUNTRY;
  const cp = countries.find((c) => c.status === "running") || countries.find((c) => c.status === "queued");
  if (!cp) { await persist(supabase, jobId, countries, null, true); return; }
  const langs = language === "all" ? EUROPE_LANGUAGES : [language];
  if (cp.status !== "running") { cp.status = "running"; cp.startedAt = Date.now(); cp.langIndex = 0; cp.cityCount = 0; }
  await persist(supabase, jobId, countries, cp.code, false);
  const idx = cp.langIndex ?? 0;
  try {
    const result = await syncOneCountry(supabaseUrl, serviceRoleKey, cp.code, langs[idx], maxCities);
    cp.cityCount = (cp.cityCount ?? 0) + result.count;
    cp.langIndex = idx + 1;
    if (cp.langIndex >= langs.length) {
      cp.status = "done"; cp.finishedAt = Date.now();
      console.log(`[bulk-sync-cities] ✓ ${cp.code}: +${cp.cityCount} cities`);
    }
  } catch (e: any) {
    cp.status = "error"; cp.error = e.message; cp.finishedAt = Date.now();
    console.warn(`[bulk-sync-cities] ✗ ${cp.code}: ${e.message}`);
  }
  const remaining = countries.some((c) => c.status === "queued" || c.status === "running");
  await persist(supabase, jobId, countries, remaining ? cp.code : null, !remaining);
  if (remaining) fireContinue(supabaseUrl, serviceRoleKey, jobId);
}

// Close jobs without progress for 10 min, marking unfinished countries as errors.
async function closeStaleJobs(supabase: any) {
  const staleBefore = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: stale } = await supabase.from("bulk_sync_jobs").select("id, countries")
    .eq("done", false).lt("updated_at", staleBefore);
  for (const j of stale || []) {
    const countries = (j.countries || []).map((c: any) =>
      c.status === "running" || c.status === "queued"
        ? { ...c, status: "error", error: "Stopped: no progress for 10 minutes", finishedAt: Date.now() }
        : c);
    await persist(supabase, j.id, countries, null, true);
  }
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
    const language = body?.language ?? "en";

     const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
     if (action === "continue") {
       if (token !== serviceRoleKey || !body?.jobId) return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
       // @ts-ignore EdgeRuntime is provided by Supabase
       EdgeRuntime.waitUntil(runStep(String(body.jobId), supabaseUrl, serviceRoleKey));
       return new Response(JSON.stringify({ ok: true }), { status: 202, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
     }
     if (!token) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
     const { data: authData, error: authError } = await supabase.auth.getUser(token);
     if (authError || !authData.user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
       const { data: isAdmin } = await supabase.rpc('has_role', { _user_id: authData.user.id, _role: 'admin' });
       if (!isAdmin || authData.user.email?.toLowerCase() !== 'rjyarik@gmail.com') return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    // ---- status ----
    if (action === "status") {
      await closeStaleJobs(supabase);
      const jobId = body?.jobId;
      if (!jobId) {
        const { data: rows } = await supabase
          .from("bulk_sync_jobs")
          .select("id, started_at, done, total, countries")
          .order("started_at", { ascending: false })
          .limit(20);
        const all = (rows || []).map((j: any) => ({
          jobId: j.id,
          startedAt: new Date(j.started_at).getTime(),
          done: j.done,
          total: j.total,
          completed: (j.countries || []).filter(
            (c: any) => c.status === "done" || c.status === "error",
          ).length,
        }));
        return new Response(JSON.stringify({ jobs: all }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { data: row } = await supabase
        .from("bulk_sync_jobs")
        .select("*")
        .eq("id", jobId)
        .maybeSingle();
      if (!row) {
        return new Response(JSON.stringify({ error: "job not found" }), {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const countries = (row.countries || []) as CountryProgress[];
      const completed = countries.filter(
        (c) => c.status === "done" || c.status === "error",
      ).length;
      return new Response(
        JSON.stringify({
          jobId: row.id,
          done: row.done,
          total: row.total,
          completed,
          countries,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ---- start ----
    // Refuse if any non-done job exists in DB (real single-flight, cross-worker).
    // Jobs whose worker died (no progress for 15 min) are closed so they don't block restarts.
    await closeStaleJobs(supabase);
    const { data: running } = await supabase
      .from("bulk_sync_jobs")
      .select("id, total, countries")
      .eq("done", false)
      .order("started_at", { ascending: false })
      .limit(1);
    if (running && running.length > 0) {
      const r = running[0];
      const completed = (r.countries || []).filter(
        (c: any) => c.status === "done" || c.status === "error",
      ).length;
      return new Response(
        JSON.stringify({
          jobId: r.id,
          alreadyRunning: true,
          completed,
          total: r.total,
          message: "A bulk sync is already running. Returning existing jobId.",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Default: Europe only. Callers may pass body.countries (explicit ISO codes)
    // or body.continents (e.g. ["AF","SA"]) to sync other regions.
    const explicitCountries: string[] = Array.isArray(body?.countries)
      ? body.countries.map((c: any) => String(c).toUpperCase()).filter(Boolean)
      : [];
    const continents: string[] = Array.isArray(body?.continents)
      ? body.continents.map((c: any) => String(c).toUpperCase()).filter(Boolean)
      : [];
    const isDefaultEurope = explicitCountries.length === 0 && continents.length === 0;

    let requested: string[];
    if (explicitCountries.length > 0) {
      requested = explicitCountries;
    } else {
      const codes = isDefaultEurope ? ["EU"] : continents;
      const { data: rows, error: countriesError } = await supabase
        .from('geo_countries').select('code').in('continent_code', codes);
      if (countriesError) throw countriesError;
      requested = (rows || []).map((c: { code: string }) => c.code);
    }
    if (requested.length === 0) return new Response(JSON.stringify({ error: 'No countries found' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const { data: existing } = await supabase
      .from("geo_cities")
      .select("country_code")
      .in("country_code", requested);
    const haveCities = new Set<string>((existing || []).map((r: any) => r.country_code));
    const force = body?.force === true;
    const todo = force ? requested : requested.filter((c) => !haveCities.has(c));
    const maxCities = isDefaultEurope ? 0 : Number(body?.maxCities) > 0 ? Number(body.maxCities) : DEFAULT_MAX_CITIES_PER_COUNTRY;

    const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const countries: CountryProgress[] = todo.map((code) => ({ code, status: "queued" as JobStatus }));

    await supabase.from("bulk_sync_jobs").insert({
      id: jobId,
      total: todo.length,
      countries,
      language,
       max_cities: maxCities,
    });

    // @ts-ignore EdgeRuntime is provided by Supabase
    EdgeRuntime.waitUntil(runStep(jobId, supabaseUrl, serviceRoleKey));

    return new Response(
      JSON.stringify({
        jobId,
        queued: todo.length,
        skipped: requested.length - todo.length,
        countries: todo,
        maxCities,
        message: `Started bulk sync for ${todo.length} countries (max ${maxCities} cities each).`,
      }),
      { status: 202, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (e: any) {
    console.error("[bulk-sync-cities] error:", e);
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
