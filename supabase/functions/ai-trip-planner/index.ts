import "../_shared/placesNewShim.ts";

import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";
import {
  type LocationContext,
  type LocationType,
  verifyPlaceInLocation,
  locationPromptClause,
} from "../_shared/locationValidator.ts";
import { buildBatchFromCache } from "../_shared/dbCacheBuilder.ts";
import { resolveCityCenter, buildLocationBias, type CityCenter } from "../_shared/cityCenter.ts";
import { upsertBackupPlace, findBackupCandidates } from "../_shared/backupPlacesStore.ts";
import { startGoogleMetrics, bumpForUrl, logGoogleMetrics, type GoogleMetrics } from "../_shared/googleMetrics.ts";

// Per-invocation Google API call counter. Using a module-level mutable ref so
// that all in-flight fetches inside one request can write to the same counter.
// Each request resets it via beginGoogleMetrics().
let _googleMetrics: GoogleMetrics | null = null;
const _origFetch = globalThis.fetch;
// Patch fetch ONCE — every request reuses the same wrapper but writes to the
// metrics object that's currently active.
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  try {
    const url = typeof input === "string" ? input : (input instanceof URL ? input.toString() : input.url);
    if (_googleMetrics && url.includes("maps.googleapis.com")) {
      bumpForUrl(_googleMetrics, url);
    }
  } catch { /* ignore */ }
  return _origFetch(input, init);
}) as typeof fetch;

function beginGoogleMetrics(): GoogleMetrics {
  _googleMetrics = startGoogleMetrics();
  return _googleMetrics;
}
function endGoogleMetrics(fnName: string, ctx: Record<string, unknown> = {}): void {
  if (_googleMetrics) {
    logGoogleMetrics(_googleMetrics, fnName, ctx);
    _googleMetrics = null;
  }
}

const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
const DASHSCOPE_API_KEY = Deno.env.get("DASHSCOPE_API_KEY");
const GOOGLE_PLACES_API_KEY = (Deno.env.get("GOOGLE_API_KEY") ?? Deno.env.get("GOOGLE_PLACES_API_KEY"));
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");

const MAX_PLACES_PER_DAY = 5;
// Places inside one day must be within this distance of each other (walking-friendly).
const INTRA_DAY_PROXIMITY_KM = 3;

const MIN_PLACES_PER_DAY = 2;
const MAX_BATCH_RETRIES = 2;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Helper: timing log
const T0 = () => performance.now();
const dt = (start: number) => `${Math.round(performance.now() - start)}ms`;

const BATCH_SIZE = 5; // days per AI call

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const tStart = T0();
  beginGoogleMetrics();

  try {
    const { filters, aiModel = "openai", language = "en", userId, location, locationType, locationRadiusKm, existingPlaceNames = [], cacheSeed = 0, fingerprint = null } = await req.json();
    console.log("[timing] request received");
    console.log("Received trip filters:", filters, "model:", aiModel, "language:", language, "userId:", userId, "location:", location, "locationType:", locationType, "radiusKm:", locationRadiusKm, "existingPlaceNames:", existingPlaceNames?.length, "cacheSeed:", cacheSeed);

    // ── Plan creation limit check ──────────────────────────────
    {
      const ipRaw = (req.headers.get("x-forwarded-for") || "").split(",")[0]?.trim() || "";
      const salt = Deno.env.get("ADMIN_TASK_TOKEN") || "planvia";
      let ipHash: string | null = null;
      if (ipRaw) {
        const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt + ":" + ipRaw));
        ipHash = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
      }
      const fpHash = typeof fingerprint === "string" && fingerprint ? fingerprint.slice(0, 128) : null;
      const limitClient = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);
      const { data: limitCheck, error: limitErr } = await limitClient.rpc("can_create_plan", {
        _user_id: userId || null,
        _ip_hash: ipHash,
        _fingerprint: fpHash,
      });
      if (limitErr) {
        console.warn("[limit] can_create_plan rpc error:", limitErr.message);
      } else if (limitCheck && (limitCheck as any).allowed === false) {
        console.log("[limit] denied:", limitCheck);
        return new Response(JSON.stringify({
          success: false,
          error: "plan_limit_reached",
          limit: limitCheck,
        }), { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      } else {
        console.log("[limit] allowed:", limitCheck);
      }
      // stash for logging after save
      (globalThis as any).__planCreateCtx = { ipHash, fpHash };
    }

    const totalDays = getDurationInDays(filters?.duration?.[0] || "week");

    const locationCtx: LocationContext = {
      type: (locationType as LocationType) || (location?.type) || "unknown",
      city: location?.city || undefined,
      region: location?.region || undefined,
      country: location?.country || undefined,
      continent: location?.continent || undefined,
    };
    console.log("Location context:", locationCtx);

    // Per-day proximity rule: places within a single day must be within 30 km of each other.
    // This applies regardless of locationType (city/region/country/continent).
    const effectiveRadiusKm = locationRadiusKm ?? 30;
    console.log(`[radius] intra-day max distance = ${effectiveRadiusKm}km (location type: ${locationCtx.type})`);

    console.log(`[stream] total days: ${totalDays}, batch size: ${BATCH_SIZE}, batches: ${Math.ceil(totalDays / BATCH_SIZE)}`);

    // ── BATCH 1: try DB cache first, fall back to AI ─────────────
    const batch1End = Math.min(BATCH_SIZE, totalDays);

    // Attempt to satisfy the first batch from places already in the DB. This skips both the AI
    // call (~25-35s) and the Google geocode loop (~5-10s) for popular destinations.
    const tCache = T0();
    const userActivities: string[] = Array.isArray(filters?.activities) ? filters.activities : [];
    const cacheResult = await buildBatchFromCache(
      SUPABASE_URL!,
      SUPABASE_SERVICE_ROLE_KEY!,
      locationCtx,
      userActivities,
      existingPlaceNames,
      batch1End,
      Number(cacheSeed) || 0,
    );
    console.log(`[timing] cache lookup: ${dt(tCache)} (success=${!!cacheResult})`);

    let batch1: { success: boolean; content?: any; model?: string; error?: string };
    let cacheUsedDays = 0;

    if (cacheResult && cacheResult.daysProduced >= 3) {
      // Use cached data as batch1 — no AI call, no geocode.
      cacheUsedDays = cacheResult.daysProduced;
      batch1 = { success: true, content: cacheResult.batchContent, model: "db-cache" };
      console.log(`[cache] ✓ using ${cacheUsedDays} days from DB cache (${cacheResult.candidatesFound} candidates available)`);
    } else {
      // Fallback: AI generation as before.
      const tBatch1 = T0();
      batch1 = await generateBatch({
        filters, language, aiModel, locationCtx,
        dayStart: 1, dayEnd: batch1End, totalDays,
        existingPlaceNames, isFirstBatch: true,
        locationRadiusKm: effectiveRadiusKm,
      });
      console.log(`[timing] batch 1 AI (days 1-${batch1End}): ${dt(tBatch1)}`);
    }

    if (!batch1.success || !batch1.content?.data?.length) {
      return new Response(JSON.stringify({
        success: false,
        error: batch1.error || "AI generated an empty trip plan. Please try again.",
      }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // If cache produced fewer than batch1End days, the AI still needs to fill the gap in the
    // background — adjust days_generated accordingly.
    const daysGeneratedNow = cacheUsedDays > 0 ? cacheUsedDays : batch1End;

    const tSave = T0();
    const savedTripPlan = await saveTripPlanToDatabase(
      batch1.content, userId, language, location, locationType, effectiveRadiusKm,
      {
        generation_status: totalDays > daysGeneratedNow ? "streaming" : "done",
        total_days_planned: totalDays,
        days_generated: daysGeneratedNow,
        cache_seed: Number(cacheSeed) || 0,
      },
      typeof fingerprint === "string" ? fingerprint : null,
    );

    console.log(`[timing] save batch 1 to DB: ${dt(tSave)} (source=${cacheUsedDays > 0 ? "cache" : "ai"})`);

    const planId = savedTripPlan.tripPlanId;
    const batch1PlaceIds = savedTripPlan.placeIds;
    const batch1PlaceNames = collectPlaceNames(batch1.content);

    // Log creation for limit accounting (fire and forget)
    try {
      const ctx = (globalThis as any).__planCreateCtx || {};
      const logClient = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);
      logClient.rpc("log_plan_creation", {
        _user_id: userId || null,
        _ip_hash: ctx.ipHash || null,
        _fingerprint: ctx.fpHash || null,
        _trip_plan_id: planId,
      }).then(({ error }) => {
        if (error) console.warn("[limit] log_plan_creation error:", error.message);
      });
    } catch (e) { console.warn("[limit] log error:", String(e)); }

    // Process a single batch's post-work (enrichment + photo replacement + place translation) in parallel
    const processBatchPostWork = async (batchLabel: string, placeIds: string[]) => {
      if (placeIds.length === 0) return;
      const tPost = T0();
      try {
        const tEnrich = T0();
        await enrichPlacesInline(placeIds, planId);
        console.log(`[bg][${batchLabel}][timing] enrichment: ${dt(tEnrich)}`);

        const tReplace = T0();
        const fullPlan = await loadFullPlanForReplace(planId);
        await replacePlacesWithoutPhotos(planId, fullPlan, language);
        // Pick the cover only after enrichment + replacements are done.
        await setTripPlanCover(
          createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!),
          planId,
          `${SUPABASE_URL}/storage/v1/object/public/images`,
        );
        console.log(`[bg][${batchLabel}][timing] replacePhotos: ${dt(tReplace)}`);

        // Translate places (names/addresses/descriptions) to EN/ES/RU.
        // Pass ALL current place_ids of the plan — translate-plan will skip
        // already-translated ones. This naturally covers any swaps done by
        // replacePlacesWithoutPhotos.
        try {
          const tTransPlaces = T0();
          const supabaseLocal = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);
          const { data: linkRows } = await supabaseLocal
            .from("trip_plan_places")
            .select("place_id")
            .eq("trip_plan_id", planId);
          const currentPlaceIds = Array.from(new Set((linkRows ?? []).map((r: any) => r.place_id).filter(Boolean)));
          if (currentPlaceIds.length > 0) {
            const transRes = await fetch(`${SUPABASE_URL}/functions/v1/translate-plan`, {
              method: "POST",
              headers: { "Content-Type": "application/json", "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` },
              body: JSON.stringify({ placeIds: currentPlaceIds }),
            });
            const transData = await transRes.json().catch(() => ({}));
            console.log(`[bg][${batchLabel}][timing] translatePlaces (${currentPlaceIds.length}): ${dt(tTransPlaces)}`, JSON.stringify(transData).substring(0, 200));
          }
        } catch (transErr) {
          console.warn(`[bg][${batchLabel}] place translation failed:`, transErr instanceof Error ? transErr.message : String(transErr));
        }
      } catch (err) {
        console.warn(`[bg][${batchLabel}] post-work failed:`, err instanceof Error ? err.message : String(err));
      }
      console.log(`[bg][${batchLabel}][timing] total post-work: ${dt(tPost)}`);
    };

    // Kick off post-work for batch 1 immediately, in parallel with subsequent generation
    const postWorkPromises: Promise<void>[] = [];
    postWorkPromises.push(processBatchPostWork("batch1", batch1PlaceIds));

    // (A) Fire translate-plan right after batch 1 — name/description don't change later
    const translatePromise = (async () => {
      try {
        const tTrans = T0();
        const translateRes = await fetch(`${SUPABASE_URL}/functions/v1/translate-plan`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` },
          body: JSON.stringify({ planId }),
        });
        const translateData = await translateRes.json();
        console.log(`[bg][timing] translation (early, after batch1): ${dt(tTrans)}`, "result:", JSON.stringify(translateData).substring(0, 200));
      } catch (translateErr) {
        console.warn("[bg] early translation failed:", translateErr instanceof Error ? translateErr.message : String(translateErr));
      }
    })();

    const backgroundWork = async () => {
      const tBg = T0();
      const allPlaceNames = new Set<string>(batch1PlaceNames);

      // (A2) Top up batch 1 immediately if any of its days are short.
      try {
        const batch1FillRes = await fillIncompleteDays({
          tripPlanId: planId,
          dayStart: 1, dayEnd: batch1End,
          filters, language, aiModel, locationCtx,
          locationRadiusKm: effectiveRadiusKm,
          allPlaceNames,
          planTitle: batch1.content.title,
        });
        if (batch1FillRes.placeIds.length > 0) {
          postWorkPromises.push(processBatchPostWork("fill-batch1", batch1FillRes.placeIds));
        }
      } catch (fillErr) {
        console.warn(`[bg] batch1 fill failed:`, fillErr instanceof Error ? fillErr.message : String(fillErr));
      }

      // (B2) Build remaining batch ranges, then process in parallel pairs.
      // Start from the day AFTER what we've already produced (cache OR AI batch1).
      const ranges: Array<{ dayStart: number; dayEnd: number }> = [];
      for (let dayStart = daysGeneratedNow + 1; dayStart <= totalDays; dayStart += BATCH_SIZE) {
        ranges.push({ dayStart, dayEnd: Math.min(dayStart + BATCH_SIZE - 1, totalDays) });
      }

      try {
        for (let i = 0; i < ranges.length; i += 2) {
          const pair = ranges.slice(i, i + 2);
          const exclusionSnapshot = [...existingPlaceNames, ...Array.from(allPlaceNames)];
          const tPair = T0();
          console.log(`[bg] generating PAIR ${pair.map(r => `${r.dayStart}-${r.dayEnd}`).join(" + ")} (parallel, exclusion=${exclusionSnapshot.length})...`);

          const pairResults = await Promise.all(pair.map(({ dayStart, dayEnd }) =>
            generateBatch({
              filters, language, aiModel, locationCtx,
              dayStart, dayEnd, totalDays,
              existingPlaceNames: exclusionSnapshot,
              isFirstBatch: false,
              planTitle: batch1.content.title,
              locationRadiusKm: effectiveRadiusKm,
            }).then(res => ({ dayStart, dayEnd, res }))
          ));
          console.log(`[bg][timing] pair ${pair.map(r => `${r.dayStart}-${r.dayEnd}`).join(" + ")}: ${dt(tPair)}`);

          // Append sequentially so cross-batch dedupe inside the pair works
          for (const { dayStart, dayEnd, res: batch } of pairResults) {
            if (!batch.success || !batch.content?.data?.length) {
              console.warn(`[bg] batch ${dayStart}-${dayEnd} produced no data, skipping`);
              await markPlanProgress(planId, dayEnd);
              continue;
            }

            // (C) Post-dedupe vs everything we've appended so far this run
            const dedupedContent = dedupeBatchAgainst(batch.content, allPlaceNames);
            const appendRes = await appendBatchToPlan(planId, dedupedContent);
            for (const name of collectPlaceNames(dedupedContent)) allPlaceNames.add(name);

            console.log(`[bg] appended batch days ${dayStart}-${dayEnd}, +${appendRes.placeIds.length} places`);

            // (D) Top up any day that ended up with < MIN_PLACES_PER_DAY
            // (either AI returned fewer days than requested, or dedupe stripped
            // too much). Tries backup_places pool first, then up to 2 AI retries.
            try {
              const fillRes = await fillIncompleteDays({
                tripPlanId: planId,
                dayStart, dayEnd,
                filters, language, aiModel, locationCtx,
                locationRadiusKm: effectiveRadiusKm,
                allPlaceNames,
                planTitle: batch1.content.title,
              });
              if (fillRes.placeIds.length > 0) {
                postWorkPromises.push(processBatchPostWork(`fill-${dayStart}-${dayEnd}`, fillRes.placeIds));
              }
            } catch (fillErr) {
              console.warn(`[bg] fill ${dayStart}-${dayEnd} failed:`, fillErr instanceof Error ? fillErr.message : String(fillErr));
            }

            await markPlanProgress(planId, dayEnd);
            postWorkPromises.push(processBatchPostWork(`batch-${dayStart}-${dayEnd}`, appendRes.placeIds));
          }
        }

        await markPlanStatus(planId, "done", null);
        console.log(`[bg] generation marked done, awaiting ${postWorkPromises.length} post-work tasks...`);
      } catch (err) {
        console.error("[bg] generation failed:", err instanceof Error ? err.message : String(err));
        await markPlanStatus(planId, "failed", err instanceof Error ? err.message : String(err));
      }

      // Wait for all per-batch enrichment/photo tasks AND the early translation
      await Promise.allSettled([...postWorkPromises, translatePromise]);
      console.log(`[bg][timing] all post-work + translation settled: ${dt(tBg)}`);

      console.log(`[bg][timing] total background: ${dt(tBg)}`);
      endGoogleMetrics("ai-trip-planner", { plan: planId });
    };

    // @ts-ignore: EdgeRuntime is a Supabase Edge global
    if (typeof EdgeRuntime !== "undefined" && (EdgeRuntime as any).waitUntil) {
      // @ts-ignore
      (EdgeRuntime as any).waitUntil(backgroundWork());
    } else {
      backgroundWork().catch((e) => console.warn("[bg] error:", e));
    }

    console.log(`[timing] TOTAL until response: ${dt(tStart)}`);

    return new Response(JSON.stringify({
      success: true,
      content: batch1.content,
      tripPlanId: planId,
      placeIds: batch1PlaceIds,
      model: batch1.model,
      generation_status: totalDays > daysGeneratedNow ? "streaming" : "done",
      total_days_planned: totalDays,
      days_generated: daysGeneratedNow,
      source: cacheUsedDays > 0 ? "cache" : "ai",
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Error in AI trip planner function:", error);
    return new Response(
      JSON.stringify({ success: false, error: error instanceof Error ? error.message : String(error) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

// ── Helpers ─────────────────────────────────────────────────
function collectPlaceNames(content: any): string[] {
  const names: string[] = [];
  for (const day of content?.data || []) {
    for (const p of day.places || []) {
      if (p.name) names.push(p.name);
    }
  }
  return names;
}
// (C) Post-dedupe: drop non-repeatable places whose name was already used in this plan,
// AND drop duplicates that appear twice within the same day (AI sometimes repeats).
// Mutates a shallow clone of the batch and returns it.
function dedupeBatchAgainst(batchContent: any, alreadySeenNames: Set<string>): any {
  if (!batchContent?.data) return batchContent;
  const seenLower = new Set(Array.from(alreadySeenNames).map(n => n.toLowerCase().trim()));
  const cloned = { ...batchContent, data: [] as any[] };
  let droppedCross = 0;
  let droppedIntraDay = 0;
  for (const day of batchContent.data) {
    // Per-day Set — catches duplicates within the same day even for repeatable places
    // (we never want the SAME place twice in one day, period).
    const seenInDay = new Set<string>();
    const filtered = (day.places || []).filter((p: any) => {
      const key = (p.name || "").toLowerCase().trim();
      if (!key) return false;
      // 1) Intra-day dedup — always drop, even for repeatable types
      if (seenInDay.has(key)) {
        droppedIntraDay++;
        console.log(`[dedupe] intra-day duplicate dropped: "${p.name}" (day ${day.day})`);
        return false;
      }
      seenInDay.add(key);
      // 2) Cross-day dedup — only drop if non-repeatable
      if (isRepeatablePlace(p.name || "", p.types || [])) return true;
      if (seenLower.has(key)) { droppedCross++; return false; }
      seenLower.add(key);
      return true;
    });
    cloned.data.push({ ...day, places: filtered });
  }
  if (droppedCross > 0) console.log(`[dedupe] dropped ${droppedCross} cross-batch duplicate place(s)`);
  if (droppedIntraDay > 0) console.log(`[dedupe] dropped ${droppedIntraDay} intra-day duplicate place(s)`);
  return cloned;
}

async function markPlanStatus(planId: string, status: "done" | "failed" | "streaming", error: string | null) {
  const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);
  const update: any = { generation_status: status };
  if (error !== undefined) update.generation_error = error;
  await supabase.from("trip_plans").update(update).eq("id", planId);
}

async function markPlanProgress(planId: string, daysGenerated: number) {
  const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);
  await supabase.from("trip_plans").update({ days_generated: daysGenerated }).eq("id", planId);
}

async function loadFullPlanForReplace(planId: string): Promise<any> {
  const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);
  const { data } = await supabase.from("trip_plans").select("name").eq("id", planId).single();
  return { title: data?.name || "" };
}

async function generateBatch(opts: {
  filters: any; language: string; aiModel: string; locationCtx: LocationContext;
  dayStart: number; dayEnd: number; totalDays: number;
  existingPlaceNames: string[]; isFirstBatch: boolean; planTitle?: string;
  locationRadiusKm?: number;
}): Promise<{ success: boolean; content?: any; model?: string; error?: string }> {
  const prompt = formatBatchPrompt(opts);

  let aiResponse;
  try {
    if (opts.aiModel === "dashscope" && DASHSCOPE_API_KEY) {
      aiResponse = await callDashScope(prompt, opts.language);
    } else {
      aiResponse = await callOpenAI(prompt, opts.language);
    }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }

  if (!aiResponse.success) return aiResponse as any;

  let parsed: any = aiResponse.content;
  if (typeof parsed === "string") {
    try { parsed = JSON.parse(parsed); } catch { return { success: false, error: "Failed to parse AI JSON" }; }
  }
  if (!parsed?.data || !Array.isArray(parsed.data) || parsed.data.length === 0) {
    return { success: false, error: "Empty batch" };
  }

  // Force day numbers to match requested range, in case AI returns 1..N instead of dayStart..dayEnd
  parsed.data = parsed.data.map((d: any, i: number) => ({ ...d, day: opts.dayStart + i }));

  // Filter duplicates from existingPlaceNames
  if (opts.existingPlaceNames.length > 0) {
    const existingLower = new Set(opts.existingPlaceNames.map((n: string) => n.toLowerCase().trim()));
    for (const day of parsed.data) {
      day.places = (day.places || []).filter((p: any) => {
        if (isRepeatablePlace(p.name || "", p.types || [])) return true;
        return !existingLower.has((p.name || "").toLowerCase().trim());
      });
    }
    parsed.data = parsed.data.filter((d: any) => (d.places || []).length > 0);
  }

  if (GOOGLE_PLACES_API_KEY && opts.locationCtx.type !== "unknown") {
    try { parsed = await validateAndReplaceWithBackups(parsed, opts.locationCtx, opts.locationRadiusKm ?? 30); }
    catch (err) { console.warn("[batch] validation failed:", err instanceof Error ? err.message : String(err)); }
  }
  for (const day of parsed.data || []) delete day.backup_places;

  try {
    parsed = await optimizePlanByProximity(parsed, intraDayRadiusKm(opts.locationCtx.type));
  } catch (err) {
    console.warn("[batch] proximity failed:", err instanceof Error ? err.message : String(err));
  }
  parsed = stripCoordHints(parsed);


  return { success: true, content: parsed, model: aiResponse.model };
}

// ── System prompt by language ────────────────────────────────
function getSystemPrompt(language: string): string {
  const prompts: Record<string, string> = {
    ru: "Ты профессиональный планировщик путешествий. Отвечай ТОЛЬКО в валидном JSON формате, без дополнительного текста, без markdown блоков.",
    en: "You are a professional travel planner. Respond ONLY in valid JSON format, no additional text, no markdown blocks.",
    es: "Eres un planificador de viajes profesional. Responde SOLO en formato JSON válido, sin texto adicional, sin bloques markdown.",
  };
  return prompts[language] || prompts.en;
}

// ── OpenAI GPT ──────────────────────────────────────────────
async function callOpenAI(prompt: string, language: string) {
  if (!OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is not configured");
  }

  console.log("Calling OpenAI API...");

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: getSystemPrompt(language) },
        { role: "user", content: prompt }
      ],
      max_tokens: 16000,
      temperature: 0.3,
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error("OpenAI API error:", error);
    throw new Error(`OpenAI API returned ${response.status}: ${error}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content;
  const finishReason = data.choices?.[0]?.finish_reason;

  if (finishReason === "length") {
    console.warn("OpenAI response truncated due to token limit");
    throw new Error("AI response was truncated. Try a shorter duration.");
  }

  if (!content) {
    throw new Error("Invalid response format from OpenAI API");
  }

  console.log("OpenAI finish_reason:", finishReason, "content length:", content.length);

  try {
    return { success: true, content: JSON.parse(content), model: "gpt-4o-mini" };
  } catch {
    console.warn("Failed to parse OpenAI content as JSON, returning raw string");
    return { success: true, content, model: "gpt-4o-mini" };
  }
}

// ── DashScope Qwen ──────────────────────────────────────────
async function callDashScope(prompt: string, language: string) {
  const MODEL = "qwen2.5-max-plus";
  console.log("Calling DashScope API...");

  const response = await fetch("https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${DASHSCOPE_API_KEY}`,
      "X-DashScope-Client": "web",
    },
    body: JSON.stringify({
      model: MODEL,
      input: {
        messages: [
          { role: "system", content: getSystemPrompt(language) },
          { role: "user", content: prompt }
        ]
      },
      parameters: { max_tokens: 16000, temperature: 0.3, top_p: 0.8, result_format: "message", enable_search: true, incremental_output: false }
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error("DashScope API error:", error);
    throw new Error(`DashScope API returned ${response.status}: ${error}`);
  }

  const data = await response.json();
  const content = data.output?.choices?.[0]?.message?.content;
  if (!content) throw new Error("Invalid response format from DashScope API");

  try {
    return { success: true, content: JSON.parse(content), model: MODEL };
  } catch {
    return { success: true, content, model: MODEL };
  }
}

// ── Prompt (batch-aware) ────────────────────────────────────
function formatBatchPrompt(opts: {
  filters: any;
  language: string;
  locationCtx?: LocationContext;
  dayStart: number;
  dayEnd: number;
  totalDays: number;
  existingPlaceNames: string[];
  isFirstBatch: boolean;
  planTitle?: string;
}) {
  const { filters, language, locationCtx, dayStart, dayEnd, totalDays, existingPlaceNames, isFirstBatch, planTitle } = opts;

  const destinations = typeof filters.destinations === "string"
    ? filters.destinations
    : (filters.destinations?.join(", ") || "any interesting place");
  const activities = filters.activities?.join(", ") || "various";
  const budget = filters.budget?.join(", ") || "medium";
  const langName = { ru: "Russian", en: "English", es: "Spanish" }[language] || "English";

  const exclusionBlock = existingPlaceNames.length > 0
    ? `\n- CRITICAL EXCLUSION RULE: The following places are ALREADY in this trip plan (other days). Do NOT include any of them. Suggest completely different, new places:\n${existingPlaceNames.slice(0, 200).map(n => `  • "${n}"`).join("\n")}\n`
    : "";

  const locationClause = locationCtx ? locationPromptClause(locationCtx) : "";

  const batchSize = dayEnd - dayStart + 1;
  const titleLine = isFirstBatch
    ? `- The plan title should clearly describe the entire ${totalDays}-day trip (e.g. "${totalDays} days in Madrid: Culture & Food")`
    : `- Plan title is already "${planTitle || ""}". Use the SAME title in your response.`;

  return `
You are generating a CONTIGUOUS BATCH of days (${dayStart}-${dayEnd}) of a longer ${totalDays}-day trip plan to "${destinations}". Themes: ${activities}.

${locationClause}

Requirements:
- Generate EXACTLY ${batchSize} days numbered ${dayStart}, ${dayStart + 1}, ..., ${dayEnd}.
- 3 to 5 places per day (mix of attractions, restaurants/cafes, and experiences)
- Each day MUST have exactly 1 restaurant or cafe
- The remaining 2-4 places should be: museums, landmarks, parks, markets, attractions, aquariums, zoos, viewpoints, neighborhoods, etc.
- IMPORTANT: Unique attractions rule — museums, landmarks, parks, markets, attractions, aquariums, zoos and similar sightseeing places MUST NOT repeat across different days. Each such place should appear only once. Beaches and restaurants/cafes CAN repeat.
- IMPORTANT: Geographic proximity rule — within each day, all places MUST be within 30 km of each other. Do NOT mix places from opposite sides of the city in the same day.${exclusionBlock}
- Budget level: ${budget}
- Keep descriptions short (1-2 sentences)
${titleLine}
- Use REAL, existing place names that can be found on Google Maps
- Order places within each day in a logical walking/visiting sequence (morning to evening)

CRITICAL — BACKUP PLACES: For EACH day, also provide a "backup_places" array with EXACTLY 5 additional REAL alternatives that satisfy ALL the same rules. They are used to replace any main place that fails our location/quality verification. Do NOT duplicate names between "places" and "backup_places" within the same day.

ALL text content (title, description, place names, place descriptions) MUST be in ${langName} language.

Respond ONLY in JSON format using exactly this structure:

{
  "title": "${isFirstBatch ? `Trip plan title in ${langName}` : (planTitle || "")}",
  "description": "Brief trip description in ${langName}",
  "type": "plan",
  "data": [
    {
      "day": ${dayStart},
      "places": [
        { "name": "Exact real place name in ${langName}", "types": ["tourist_attraction"], "description": "Short description in ${langName}" }
      ],
      "backup_places": [
        { "name": "Exact real backup place name in ${langName}", "types": ["tourist_attraction"], "description": "Short description in ${langName}" }
      ]
    }
  ]
}

Make sure JSON is valid and contains exactly ${batchSize} day objects with consecutive day numbers ${dayStart}..${dayEnd}.
`;
}

function getDurationInDays(duration: string): number {
  const selected = Number(duration);
  if (Number.isInteger(selected) && selected >= 2 && selected <= 30) return selected;
  switch (duration) {
    case "weekend": return 2;
    case "week": return 7;
    case "twoweeks": return 14;
    case "month": return 30;
    default: return 7;
  }
}

// ── Proximity optimization ──────────────────────────────────
interface PlaceWithCoords {
  name: string;
  types: string[];
  description: string;
  lat: number;
  lng: number;
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function geocodePlace(placeName: string, destination: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const query = encodeURIComponent(`${placeName}, ${destination}`);
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${query}&key=${GOOGLE_PLACES_API_KEY}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.status === "OK" && data.results?.[0]) {
      const loc = data.results[0].geometry.location;
      return { lat: loc.lat, lng: loc.lng };
    }
    console.warn(`Geocode failed for "${placeName}": ${data.status}`);
    return null;
  } catch (err) {
    console.warn(`Geocode error for "${placeName}":`, err.message);
    return null;
  }
}

// Resolve a place name to a Google place_id (text search), with optional locationBias.
async function findGooglePlaceId(
  placeName: string,
  locationCtx?: LocationContext,
  cityCenter?: CityCenter | null,
): Promise<string | null> {
  if (!GOOGLE_PLACES_API_KEY || !placeName) return null;
  try {
    const ctxBits = [locationCtx?.city, locationCtx?.region, locationCtx?.country].filter(Boolean).join(", ");
    const query = ctxBits ? `${placeName}, ${ctxBits}` : placeName;
    const bias = buildLocationBias(cityCenter ?? null);
    const url = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(query)}&inputtype=textquery&fields=place_id${bias ? `&${bias}` : ""}&key=${GOOGLE_PLACES_API_KEY}`;
    const r = await fetch(url);
    const d = await r.json();
    return d.candidates?.[0]?.place_id || null;
  } catch {
    return null;
  }
}

function isRepeatablePlace(name: string, types: string[] = []): boolean {
  const lower = (name || "").toLowerCase();
  const tl = (types || []).map(t => t.toLowerCase());
  const kws = [
    "restaurant","cafe","coffee","bar","pub","bistro","eatery","diner","grill","kitchen","pizzeria",
    "bakery","buffet","tavern","food court","beach","shore","coast","seaside","playa",
    "ресторан","кафе","бар","паб","бистро","столовая","пляж","берег"
  ];
  const repTypes = ["restaurant","cafe","food","bar","bakery","meal_takeaway","beach"];
  return kws.some(k => lower.includes(k)) || tl.some(t => repTypes.includes(t));
}

/**
 * For each day, verify each main place is inside locationCtx. If not, replace with the
 * first valid backup place from the same day's "backup_places" array.
 * If no backup is valid, drop the place.
 */
async function validateAndReplaceWithBackups(
  plan: any,
  locationCtx: LocationContext,
  locationRadiusKm: number,
): Promise<any> {
  if (!plan?.data) return plan;

  // City center is used ONLY as a Google Places search bias (helps disambiguate
  // names like "Paris" → Paris, FR vs Paris, TX). It is NOT used as a hard
  // distance gate. Per-day proximity is enforced pairwise between places.
  const center = await resolveCityCenter(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, locationCtx);
  if (center) {
    console.log(`[validate] search bias center for "${locationCtx.city || locationCtx.region || locationCtx.country}": (${center.lat.toFixed(3)},${center.lng.toFixed(3)})`);
  }
  const maxIntraDayKm = locationRadiusKm || 30;
  console.log(`[validate] intra-day max pairwise distance = ${maxIntraDayKm}km`);

  // Pre-fetch DB backup pool for this city (cheap query, may be empty on first runs).
  const dbBackupPool = locationCtx.type === "city" && locationCtx.city
    ? await findBackupCandidates(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, {
        city: locationCtx.city,
        excludeNames: collectAllPlanNames(plan),
        limit: 30,
      })
    : [];
  console.log(`[validate] DB backup pool: ${dbBackupPool.length} candidates for ${locationCtx.city || "?"}`);
  const usedDbBackupIds = new Set<string>();

  let totalChecked = 0;
  let totalReplaced = 0;
  let totalReplacedFromDb = 0;
  let totalDropped = 0;
  let totalProximityDropped = 0;

  type ValidatedPlace = { place: any; lat?: number; lng?: number };

  // Per-plan cache of names we already proved invalid in this run — never re-check them
  // (saves repeated Google calls when the same backup is offered across days/retries).
  const rejectedNames = new Set<string>();
  const MAX_AI_BACKUP_CHECKS_PER_INVALID = 2;

  for (const day of plan.data) {
    const validatedPlaces: ValidatedPlace[] = [];
    const aiBackups: any[] = Array.isArray(day.backup_places) ? [...day.backup_places] : [];
    const usedBackupNames = new Set<string>();

    for (const place of day.places || []) {
      totalChecked++;
      const repeatable = isRepeatablePlace(place.name, place.types || []);
      const skipCityCheck = repeatable && locationCtx.type === "city";

      if (skipCityCheck) {
        validatedPlaces.push({ place });
        continue;
      }

      const gid = await findGooglePlaceId(place.name, locationCtx, center);
      if (!gid) {
        validatedPlaces.push({ place }); // fail-open
        continue;
      }

      // No coord gate from center — only textual location match.
      const verdict = await verifyPlaceInLocation(gid, locationCtx);
      if (verdict.ok) {
        validatedPlaces.push({ place, lat: verdict.lat, lng: verdict.lng });
        continue;
      }

      console.log(`[validate] Day ${day.day} — invalid "${place.name}": ${verdict.reason}. Trying DB backups first, then AI...`);

      let replaced = false;

      // (1) Prefer DB backup pool — already validated, no Google calls needed.
      if (dbBackupPool.length > 0) {
        const placeTypesLower = (place.types || []).map((t: string) => t.toLowerCase());
        const candidate = dbBackupPool.find((c) => {
          if (usedDbBackupIds.has(c.google_place_id)) return false;
          if (placeTypesLower.length === 0) return true;
          const cTypes = (c.types || []).map((t) => t.toLowerCase());
          return cTypes.some((t) => placeTypesLower.includes(t));
        }) || dbBackupPool.find((c) => !usedDbBackupIds.has(c.google_place_id));
        if (candidate) {
          usedDbBackupIds.add(candidate.google_place_id);
          validatedPlaces.push({
            place: {
              name: candidate.name,
              types: candidate.types || place.types,
              description: "",
            },
            lat: candidate.latitude,
            lng: candidate.longitude,
          });
          replaced = true;
          totalReplacedFromDb++;
          console.log(`[validate]  └ replaced with DB backup "${candidate.name}"`);
        }
      }

      // (2) AI-suggested backups — capped at MAX_AI_BACKUP_CHECKS_PER_INVALID Google checks
      // and skipping any name we already rejected in this run.
      if (!replaced) {
        let aiChecks = 0;
        for (const bp of aiBackups) {
          if (!bp?.name || usedBackupNames.has(bp.name)) continue;
          if (rejectedNames.has(bp.name)) {
            console.log(`[validate]  └ AI backup "${bp.name}" skipped (already rejected earlier)`);
            continue;
          }
          if (aiChecks >= MAX_AI_BACKUP_CHECKS_PER_INVALID) {
            console.log(`[validate]  └ AI backup check budget reached (${MAX_AI_BACKUP_CHECKS_PER_INVALID}); giving up on this place`);
            break;
          }
          aiChecks++;
          const bgid = await findGooglePlaceId(bp.name, locationCtx, center);
          if (!bgid) {
            rejectedNames.add(bp.name);
            continue;
          }
          // Pass coords from the AI candidate (if any) so verifyPlaceInLocation can
          // use the fast coord-only path and skip a Place Details call.
          const knownLatLng = (typeof bp.latitude === "number" && typeof bp.longitude === "number")
            ? { lat: bp.latitude, lng: bp.longitude }
            : undefined;
          const bv = await verifyPlaceInLocation(
            bgid,
            locationCtx,
            center ? { centerLat: center.lat, centerLng: center.lng, radiusKm: maxIntraDayKm * 2 } : undefined,
            knownLatLng,
          );
          if (!bv.ok) {
            rejectedNames.add(bp.name);
            console.log(`[validate]  └ AI backup "${bp.name}" rejected: ${bv.reason}`);
            continue;
          }
          usedBackupNames.add(bp.name);
          validatedPlaces.push({
            place: { name: bp.name, types: bp.types || place.types, description: bp.description || "" },
            lat: bv.lat,
            lng: bv.lng,
          });
          replaced = true;
          totalReplaced++;
          console.log(`[validate]  └ replaced with AI backup "${bp.name}"`);
          break;
        }
      }

      // (DB pool already tried above as step (1) — preferred over AI backups now.)

      if (!replaced) {
        totalDropped++;
        console.log(`[validate]  └ no valid backup, dropped "${place.name}"`);
      }
    }

    // ── Per-day pairwise proximity enforcement ────────────────────────────
    // Pick the medoid (place with smallest sum of distances to others) and
    // drop any place farther than maxIntraDayKm from it. Places without
    // coords are kept (fail-open).
    const withCoords = validatedPlaces.filter(p => p.lat != null && p.lng != null);
    if (withCoords.length >= 2) {
      let bestIdx = 0;
      let bestSum = Infinity;
      for (let i = 0; i < withCoords.length; i++) {
        let sum = 0;
        for (let j = 0; j < withCoords.length; j++) {
          if (i === j) continue;
          sum += haversineKm(withCoords[i].lat!, withCoords[i].lng!, withCoords[j].lat!, withCoords[j].lng!);
        }
        if (sum < bestSum) { bestSum = sum; bestIdx = i; }
      }
      const anchor = withCoords[bestIdx];
      const kept: ValidatedPlace[] = [];
      for (const vp of validatedPlaces) {
        if (vp.lat == null || vp.lng == null) { kept.push(vp); continue; }
        const d = haversineKm(anchor.lat!, anchor.lng!, vp.lat, vp.lng);
        if (d <= maxIntraDayKm) {
          kept.push(vp);
        } else {
          totalProximityDropped++;
          console.log(`[validate] Day ${day.day} — proximity drop "${vp.place.name}": ${d.toFixed(1)}km > ${maxIntraDayKm}km from anchor "${anchor.place.name}"`);
        }
      }
      day.places = kept.map(k => attachCoordHints(k));
    } else {
      day.places = validatedPlaces.map(k => attachCoordHints(k));
    }

  }

  plan.data = plan.data.filter((d: any) => (d.places || []).length > 0);
  console.log(`[validate] checked=${totalChecked}, replacedFromAI=${totalReplaced}, replacedFromDB=${totalReplacedFromDb}, dropped=${totalDropped}, proximityDropped=${totalProximityDropped}`);
  return plan;
}

function collectAllPlanNames(plan: any): string[] {
  const names: string[] = [];
  for (const day of plan?.data || []) {
    for (const p of day.places || []) if (p?.name) names.push(p.name);
    for (const p of day.backup_places || []) if (p?.name) names.push(p.name);
  }
  return names;
}

/**
 * Regroup places across the days of a batch so that each day contains only
 * places that are close to each other (default: within `intraDayKm` of the
 * day's cluster seed), then order each day by nearest-neighbour walking route.
 *
 * Coordinates come from validation (`__lat`/`__lng` attached to each place);
 * only places without them are geocoded, so this step is normally free.
 * Nothing is dropped here — places that fit no tight cluster are merged into
 * the geographically nearest day.
 */
async function optimizePlanByProximity(plan: any, intraDayKm = INTRA_DAY_PROXIMITY_KM): Promise<any> {
  const destination = plan.title || "";
  if (!plan?.data?.length) return plan;
  console.log(`[proximity] optimizing "${destination}" with intra-day radius ${intraDayKm}km`);

  type Entry = { place: any; dayIndex: number; coords: { lat: number; lng: number } | null };
  const allPlaces: Entry[] = [];
  const needGeocode: Entry[] = [];

  for (let di = 0; di < plan.data.length; di++) {
    for (const place of plan.data[di].places || []) {
      const lat = typeof place.__lat === "number" ? place.__lat : null;
      const lng = typeof place.__lng === "number" ? place.__lng : null;
      const entry: Entry = { place, dayIndex: di, coords: lat != null && lng != null ? { lat, lng } : null };
      allPlaces.push(entry);
      if (!entry.coords) needGeocode.push(entry);
    }
  }

  // Geocode only the leftovers (validation usually already provided coords).
  await Promise.all(
    needGeocode.map(e =>
      geocodePlace(e.place.name, destination)
        .then(coords => { e.coords = coords; })
        .catch(() => { /* keep null */ })
    )
  );

  const geocoded = allPlaces.filter(p => p.coords !== null);
  const notGeocoded = allPlaces.filter(p => p.coords === null);
  console.log(`[proximity] coords for ${geocoded.length}/${allPlaces.length} places (geocoded ${needGeocode.length})`);

  const numDays = plan.data.length;
  if (geocoded.length < 3 || numDays < 1) {
    console.log("[proximity] too few geocoded places, skipping");
    return stripCoordHints(plan);
  }

  // ── 1. Greedy tight clustering: seed = place with most neighbours within radius
  const unassigned = [...geocoded];
  const clusters: Entry[][] = [];
  while (unassigned.length > 0) {
    let seedIdx = 0;
    let bestNeighbours = -1;
    for (let i = 0; i < unassigned.length; i++) {
      const n = unassigned.filter((o, j) =>
        j !== i && haversineKm(unassigned[i].coords!.lat, unassigned[i].coords!.lng, o.coords!.lat, o.coords!.lng) <= intraDayKm
      ).length;
      if (n > bestNeighbours) { bestNeighbours = n; seedIdx = i; }
    }
    const seed = unassigned.splice(seedIdx, 1)[0];
    const cluster: Entry[] = [seed];
    const candidates = unassigned
      .map((o, i) => ({ i, d: haversineKm(seed.coords!.lat, seed.coords!.lng, o.coords!.lat, o.coords!.lng) }))
      .filter(c => c.d <= intraDayKm)
      .sort((a, b) => a.d - b.d)
      .slice(0, MAX_PLACES_PER_DAY - 1)
      .map(c => c.i)
      .sort((a, b) => b - a); // remove from the end first
    for (const i of candidates) cluster.push(unassigned.splice(i, 1)[0]);
    clusters.push(cluster);
  }

  const centroidOf = (c: Entry[]) => ({
    lat: c.reduce((s, p) => s + p.coords!.lat, 0) / c.length,
    lng: c.reduce((s, p) => s + p.coords!.lng, 0) / c.length,
  });

  // ── 2. Reduce clusters down to the number of days (merge smallest into nearest)
  clusters.sort((a, b) => b.length - a.length);
  while (clusters.length > numDays) {
    const small = clusters.pop()!;
    const sc = centroidOf(small);
    let bestIdx = 0;
    let bestScore = Infinity;
    for (let i = 0; i < clusters.length; i++) {
      const c = centroidOf(clusters[i]);
      const d = haversineKm(sc.lat, sc.lng, c.lat, c.lng);
      // prefer near clusters that still have room
      const score = d + (clusters[i].length >= MAX_PLACES_PER_DAY ? 1000 : 0);
      if (score < bestScore) { bestScore = score; bestIdx = i; }
    }
    clusters[bestIdx].push(...small);
    clusters.sort((a, b) => b.length - a.length);
  }

  // ── 3. Fill empty days by splitting oversized clusters
  while (clusters.length < numDays) {
    clusters.sort((a, b) => b.length - a.length);
    const biggest = clusters[0];
    if (!biggest || biggest.length < 2) break;
    const c = centroidOf(biggest);
    biggest.sort((a, b) =>
      haversineKm(a.coords!.lat, a.coords!.lng, c.lat, c.lng) - haversineKm(b.coords!.lat, b.coords!.lng, c.lat, c.lng)
    );
    clusters.push(biggest.splice(Math.ceil(biggest.length / 2)));
  }

  const dayBuckets: Entry[][] = Array.from({ length: numDays }, (_, i) => clusters[i] ?? []);

  // ── 4. Non-geocoded places go to the day with the most room
  for (const p of notGeocoded) {
    const target = dayBuckets
      .map((b, d) => ({ d, len: b.length }))
      .sort((a, b) => a.len - b.len)[0];
    dayBuckets[target.d].push(p);
  }

  // ── 5. Nearest-neighbour walking order inside each day
  for (let d = 0; d < numDays; d++) {
    const bucket = dayBuckets[d];
    const withCoords = bucket.filter(p => p.coords);
    const withoutCoords = bucket.filter(p => !p.coords);
    if (withCoords.length >= 2) {
      const ordered: Entry[] = [withCoords[0]];
      const remaining = withCoords.slice(1);
      while (remaining.length > 0) {
        const last = ordered[ordered.length - 1];
        let nearestIdx = 0;
        let nearestDist = Infinity;
        for (let i = 0; i < remaining.length; i++) {
          const dist = haversineKm(last.coords!.lat, last.coords!.lng, remaining[i].coords!.lat, remaining[i].coords!.lng);
          if (dist < nearestDist) { nearestDist = dist; nearestIdx = i; }
        }
        ordered.push(remaining.splice(nearestIdx, 1)[0]);
      }
      dayBuckets[d] = [...ordered, ...withoutCoords];
    }
  }

  // Rebuild plan data
  const optimizedData = plan.data.map((day: any, d: number) => ({
    day: day.day,
    places: (dayBuckets[d] || []).map(p => ({
      name: p.place.name,
      types: p.place.types,
      description: p.place.description,
    })),
  }));

  for (let d = 0; d < optimizedData.length; d++) {
    const coords = (dayBuckets[d] || []).filter(p => p.coords);
    let span = 0;
    for (let i = 0; i < coords.length; i++)
      for (let j = i + 1; j < coords.length; j++)
        span = Math.max(span, haversineKm(coords[i].coords!.lat, coords[i].coords!.lng, coords[j].coords!.lat, coords[j].coords!.lng));
    console.log(`[proximity] Day ${optimizedData[d].day} (span ${span.toFixed(1)}km): ${optimizedData[d].places.map((p: any) => p.name).join(" → ")}`);
  }

  return { ...plan, data: optimizedData };
}

/** Remove internal coordinate hints attached during validation. */
/** Max walking distance allowed between places of the same day, per location type. */
function intraDayRadiusKm(locationType?: string): number {
  switch (locationType) {
    case "city": return INTRA_DAY_PROXIMITY_KM;      // 3 km — walkable
    case "region": return 15;
    case "country":
    case "continent": return 30;
    default: return INTRA_DAY_PROXIMITY_KM;
  }
}

/** Carry validated coordinates on the place object so proximity needs no geocoding. */
function attachCoordHints(vp: { place: any; lat?: number; lng?: number }): any {
  if (typeof vp.lat === "number" && typeof vp.lng === "number") {
    vp.place.__lat = vp.lat;
    vp.place.__lng = vp.lng;
  }
  return vp.place;
}

function stripCoordHints(plan: any): any {

  for (const day of plan?.data || []) {
    for (const p of day.places || []) { delete p.__lat; delete p.__lng; }
  }
  return plan;
}


// ── Database ─────────────────────────────────────────────────
async function saveTripPlanToDatabase(
  tripPlanData: any,
  userId: string | null,
  language: string,
  location?: any,
  locationType?: string,
  locationRadiusKm?: number,
  statusFields?: { generation_status?: string; total_days_planned?: number; days_generated?: number; cache_seed?: number },
  sessionFingerprint?: string | null,
) {

  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase configuration is missing");
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const isAuthenticated = !!userId;
  const access = isAuthenticated ? "PERSON" : "TEMPORARY";
  const expiresAt = isAuthenticated ? null : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const planName = tripPlanData.title || tripPlanData.multilingual?.en?.title || tripPlanData.multilingual?.ru?.title || 'AI Generated Trip Plan';
  const planDescription = tripPlanData.description || tripPlanData.multilingual?.en?.description || tripPlanData.multilingual?.ru?.description || '';

  const multilingual = tripPlanData.multilingual || {};
  if (!multilingual[language]) {
    multilingual[language] = {
      name: tripPlanData.title || planName,
      description: tripPlanData.description || planDescription,
    };
  }

  // Derive location_type if not provided
  const derivedType = locationType
    || (location?.type)
    || (location?.city ? 'city' : location?.country ? 'country' : location?.continent ? 'continent' : 'unknown');

  const insertData: any = {
    name: planName,
    description: planDescription,
    multilingual,
    photos: [],
    access,
    user_id: userId || null,
    expires_at: expiresAt,
    location_type: derivedType,
    location_radius_km: locationRadiusKm ?? 30,
    session_fingerprint: !isAuthenticated && typeof sessionFingerprint === "string" ? sessionFingerprint.slice(0, 128) : null,
  };


  if (location) {
    insertData.location = location;
  }
  if (location?.region) {
    insertData.location_region = location.region;
  }

  if (statusFields) {
    if (statusFields.generation_status) insertData.generation_status = statusFields.generation_status;
    if (statusFields.total_days_planned !== undefined) insertData.total_days_planned = statusFields.total_days_planned;
    if (statusFields.days_generated !== undefined) insertData.days_generated = statusFields.days_generated;
    if (statusFields.cache_seed !== undefined) insertData.cache_seed = statusFields.cache_seed;
  }

  const { data: tripPlan, error: tripPlanError } = await supabase
    .from('trip_plans')
    .insert(insertData)
    .select()
    .single();

  if (tripPlanError) throw new Error(`Failed to create trip plan: ${tripPlanError.message}`);
  console.log("Created trip plan:", tripPlan.id, "access:", access, "user_id:", userId);

  const seenPlaces = new Map<string, number[]>();
  const allPlaceIds = new Set<string>();

  for (const dayData of tripPlanData.data || []) {
    for (let i = 0; i < dayData.places.length; i++) {
      const placeData = dayData.places[i];

      let existingPlace = null;
      const { data } = await supabase
        .from('places')
        .select('id')
        .eq('name', placeData.name)
        .maybeSingle();
      existingPlace = data;

      let placeId;

      if (existingPlace) {
        placeId = existingPlace.id;
        // Add existing places without google_place_id or photos to enrichment queue
        const { data: placeDetails } = await supabase
          .from('places')
          .select('google_place_id, photos')
          .eq('id', placeId)
          .single();
        const hasExternal = (placeDetails?.photos || []).some((u: string) =>
          typeof u === "string" && u.includes("maps.googleapis.com")
        );
        if (placeDetails && (!placeDetails.google_place_id || !placeDetails.photos || placeDetails.photos.length === 0 || hasExternal)) {
          allPlaceIds.add(placeId);
        }
      } else {
        // Try to geocode the place before inserting
        let lat: number | null = null;
        let lng: number | null = null;
        let needsGeocoding = true;
        const destination = tripPlanData.title || '';

        if (GOOGLE_PLACES_API_KEY) {
          const coords = await geocodePlace(placeData.name, destination);
          if (coords) {
            lat = coords.lat;
            lng = coords.lng;
            needsGeocoding = false;
          } else {
            console.warn(`Geocoding failed for "${placeData.name}", marking needs_geocoding=true`);
          }
        }

        const { data: newPlace, error: placeError } = await supabase
          .from('places')
          .insert({
            google_place_id: null,
            name: placeData.name,
            types: placeData.types || [],
            description: placeData.description || '',
            latitude: lat,
            longitude: lng,
            needs_geocoding: needsGeocoding,
          })
          .select()
          .single();

        if (placeError) {
          console.warn(`Insert place failed (${placeError.message}), looking up by name...`);
          const { data: fallback } = await supabase
            .from('places')
            .select('id')
            .eq('name', placeData.name)
            .maybeSingle();
          if (fallback) {
            placeId = fallback.id;
          } else {
            throw new Error(`Failed to create place: ${placeError.message}`);
          }
        } else {
          placeId = newPlace.id;
          allPlaceIds.add(placeId);
        }
      }

      const prevDays = seenPlaces.get(placeId);
      if (prevDays) {
        // Same place_id already linked in this plan — skip silently to avoid
        // unique constraint (trip_plan_id, place_id, day) violation. We never
        // want to crash the whole save just because AI repeated a place.
        console.warn(`⚠️ Skipping duplicate link for "${placeData.name}" (id: ${placeId}) — already in days [${prevDays.join(",")}], now day ${dayData.day}`);
        if (!prevDays.includes(dayData.day)) prevDays.push(dayData.day);
        continue;
      }
      seenPlaces.set(placeId, [dayData.day]);

      console.log(`Linking place "${placeData.name}" (id: ${placeId}) -> day ${dayData.day}, order ${i + 1}`);

      const { error: linkError } = await supabase
        .from('trip_plan_places')
        .insert({
          trip_plan_id: tripPlan.id,
          place_id: placeId,
          day_number: dayData.day,
          order_number: i + 1
        });

      if (linkError) {
        // Don't crash the whole plan — log and move on. A missing link is
        // recoverable later via fillIncompleteDays / drag-drop edits.
        console.error(`[save] Skipping link for "${placeData.name}" (id: ${placeId}) day ${dayData.day}: ${linkError.message}`);
        continue;
      }
    }
  }

  return { tripPlanId: tripPlan.id, success: true, placeIds: Array.from(allPlaceIds) };
}

// Append a batch of additional days to an existing plan
async function appendBatchToPlan(
  tripPlanId: string,
  batchData: any,
): Promise<{ placeIds: string[]; placeIdsByDay: Record<number, string[]> }> {
  const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);
  const allPlaceIds = new Set<string>();
  const placeIdsByDay: Record<number, string[]> = {};
  const destination = batchData.title || "";

  // Pre-fetch all already-linked (place_id, day_number) pairs for this plan so
  // we can skip duplicates BEFORE attempting an INSERT that would otherwise
  // violate the unique constraint (trip_plan_id, place_id, day).
  const { data: existingPairs } = await supabase
    .from("trip_plan_places")
    .select("place_id, day_number")
    .eq("trip_plan_id", tripPlanId);
  const linkedPairs = new Set<string>(
    (existingPairs || []).map((r: any) => `${r.place_id}:${r.day_number}`)
  );

  for (const dayData of batchData.data || []) {
    const dayNum = dayData.day;
    if (!placeIdsByDay[dayNum]) placeIdsByDay[dayNum] = [];

    // Determine the next free order_number for this day (so retries/backfill
    // append after existing places instead of colliding on (plan, day, order)).
    const { data: existingLinks } = await supabase
      .from("trip_plan_places")
      .select("order_number")
      .eq("trip_plan_id", tripPlanId)
      .eq("day_number", dayNum);
    let nextOrder = (existingLinks || []).reduce((m: number, r: any) => Math.max(m, r.order_number || 0), 0) + 1;

    for (let i = 0; i < (dayData.places || []).length; i++) {
      const placeData = dayData.places[i];

      let placeId: string | null = null;
      try {
        const { data: existingPlace } = await supabase
          .from("places")
          .select("id, google_place_id, photos")
          .eq("name", placeData.name)
          .maybeSingle();

        if (existingPlace) {
          placeId = existingPlace.id;
          const hasExternal = (existingPlace.photos || []).some((u: string) =>
            typeof u === "string" && u.includes("maps.googleapis.com")
          );
          if (!existingPlace.google_place_id || !existingPlace.photos || existingPlace.photos.length === 0 || hasExternal) {
            allPlaceIds.add(placeId);
          }
        } else {
          let lat: number | null = null;
          let lng: number | null = null;
          let needsGeocoding = true;
          if (GOOGLE_PLACES_API_KEY) {
            const coords = await geocodePlace(placeData.name, destination);
            if (coords) { lat = coords.lat; lng = coords.lng; needsGeocoding = false; }
          }
          const { data: newPlace, error: placeError } = await supabase
            .from("places")
            .insert({
              google_place_id: null,
              name: placeData.name,
              types: placeData.types || [],
              description: placeData.description || "",
              latitude: lat,
              longitude: lng,
              needs_geocoding: needsGeocoding,
            })
            .select()
            .single();

          if (placeError) {
            const { data: fb } = await supabase.from("places").select("id").eq("name", placeData.name).maybeSingle();
            if (fb) placeId = fb.id;
            else { console.error(`[append] Failed to create place "${placeData.name}": ${placeError.message} — skipping`); continue; }
          } else {
            placeId = newPlace.id;
            allPlaceIds.add(placeId);
          }
        }
      } catch (err) {
        console.error(`[append] Unexpected error resolving place "${placeData.name}": ${err instanceof Error ? err.message : String(err)} — skipping`);
        continue;
      }

      if (!placeId) continue;

      // Skip if this exact (place_id, day) is already linked — avoids unique
      // constraint violation. AI sometimes repeats the same place across
      // batches/within a day; never crash because of that.
      const pairKey = `${placeId}:${dayNum}`;
      if (linkedPairs.has(pairKey)) {
        console.warn(`[append] Skip duplicate link "${placeData.name}" -> day ${dayNum} (already linked)`);
        continue;
      }

      const { error: linkError } = await supabase.from("trip_plan_places").insert({
        trip_plan_id: tripPlanId,
        place_id: placeId,
        day_number: dayNum,
        order_number: nextOrder,
      });
      if (linkError) {
        // Don't throw — log and continue. fillIncompleteDays will top up later.
        console.error(`[append] Failed to link "${placeData.name}" to day ${dayNum}: ${linkError.message} — continuing`);
      } else {
        console.log(`[append] Linked "${placeData.name}" -> day ${dayNum}, order ${nextOrder}`);
        linkedPairs.add(pairKey);
        placeIdsByDay[dayNum].push(placeId);
        nextOrder += 1;
      }
    }
  }

  return { placeIds: Array.from(allPlaceIds), placeIdsByDay };
}

// ── Retry / fill incomplete days ─────────────────────────────────────────────
/**
 * For a given day range, find days that have < MIN_PLACES_PER_DAY linked places
 * (either completely missing or under-filled), then try to top them up:
 *  1) From the public.backup_places pool (no AI cost) for the plan's city.
 *  2) Via up to MAX_BATCH_RETRIES targeted AI calls asking ONLY for the
 *     missing/short days, passing the full exclusion list so we don't loop
 *     on duplicates.
 *
 * Returns the set of newly linked place IDs (so the caller can run post-work
 * — enrichment, photo replacement — on them).
 */
async function fillIncompleteDays(opts: {
  tripPlanId: string;
  dayStart: number;
  dayEnd: number;
  filters: any;
  language: string;
  aiModel: string;
  locationCtx: LocationContext;
  locationRadiusKm: number;
  allPlaceNames: Set<string>;
  planTitle: string;
}): Promise<{ placeIds: string[] }> {
  const { tripPlanId, dayStart, dayEnd, filters, language, aiModel, locationCtx, locationRadiusKm, allPlaceNames, planTitle } = opts;
  const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);
  const newlyLinked = new Set<string>();

  const countByDay = async (): Promise<Record<number, number>> => {
    const { data } = await supabase
      .from("trip_plan_places")
      .select("day_number")
      .eq("trip_plan_id", tripPlanId)
      .gte("day_number", dayStart)
      .lte("day_number", dayEnd);
    const counts: Record<number, number> = {};
    for (let d = dayStart; d <= dayEnd; d++) counts[d] = 0;
    for (const row of data || []) counts[row.day_number as number] = (counts[row.day_number as number] || 0) + 1;
    return counts;
  };

  const computeShortDays = (counts: Record<number, number>) =>
    Object.entries(counts)
      .filter(([_, c]) => (c as number) < MIN_PLACES_PER_DAY)
      .map(([d, c]) => ({ day: Number(d), need: MIN_PLACES_PER_DAY - (c as number) }));

  let counts = await countByDay();
  let shortDays = computeShortDays(counts);
  if (shortDays.length === 0) return { placeIds: [] };

  console.log(`[fill] days ${dayStart}-${dayEnd}: ${shortDays.length} day(s) under min (${shortDays.map(s => `d${s.day}:need${s.need}`).join(", ")})`);

  // ── Step 1: try backup_places pool ──────────────────────────────────────
  if (locationCtx.city) {
    for (const { day, need } of shortDays) {
      const candidates = await findBackupCandidates(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, {
        city: locationCtx.city,
        countryCode: undefined,
        excludeNames: Array.from(allPlaceNames),
        limit: need * 3,
      });
      if (candidates.length === 0) continue;

      const picked = candidates.slice(0, need);
      const dayBatch = {
        title: planTitle,
        data: [{
          day,
          places: picked.map(c => ({
            name: c.name,
            types: c.types || ["tourist_attraction"],
            description: "",
          })),
        }],
      };
      try {
        const res = await appendBatchToPlan(tripPlanId, dayBatch);
        for (const pid of res.placeIds) newlyLinked.add(pid);
        for (const c of picked) allPlaceNames.add(c.name);
        console.log(`[fill] day ${day}: filled ${picked.length} place(s) from backup_places pool`);
      } catch (e) {
        console.warn(`[fill] day ${day} backup append failed:`, String(e));
      }
    }
    counts = await countByDay();
    shortDays = computeShortDays(counts);
    if (shortDays.length === 0) {
      console.log(`[fill] all days satisfied via backup_places`);
      return { placeIds: Array.from(newlyLinked) };
    }
  }

  // ── Step 2: targeted AI retries ─────────────────────────────────────────
  for (let attempt = 1; attempt <= MAX_BATCH_RETRIES && shortDays.length > 0; attempt++) {
    console.log(`[fill][retry ${attempt}/${MAX_BATCH_RETRIES}] requesting AI for ${shortDays.length} short day(s): ${shortDays.map(s => `d${s.day}`).join(", ")}`);

    // We ask the AI for a fresh batch covering exactly the short days.
    // generateBatch returns a contiguous range, so for non-contiguous short
    // days we just request min..max and pick out only the days we need.
    const minDay = Math.min(...shortDays.map(s => s.day));
    const maxDay = Math.max(...shortDays.map(s => s.day));

    const batch = await generateBatch({
      filters, language, aiModel, locationCtx,
      dayStart: minDay, dayEnd: maxDay, totalDays: dayEnd, // totalDays only affects title wording
      existingPlaceNames: Array.from(allPlaceNames),
      isFirstBatch: false,
      planTitle,
      locationRadiusKm,
    });

    if (!batch.success || !batch.content?.data?.length) {
      console.warn(`[fill][retry ${attempt}] AI returned no data`);
      continue;
    }

    // Keep only the days we still need, and trim to exactly `need` places.
    const shortMap = new Map(shortDays.map(s => [s.day, s.need]));
    const filteredData: any[] = [];
    for (const day of batch.content.data) {
      const need = shortMap.get(day.day);
      if (!need) continue;
      const places = (day.places || [])
        .filter((p: any) => !allPlaceNames.has(p.name))
        .slice(0, need);
      if (places.length > 0) filteredData.push({ ...day, places });
    }

    if (filteredData.length === 0) {
      console.warn(`[fill][retry ${attempt}] AI returned only duplicates, nothing to add`);
      continue;
    }

    const trimmedBatch = { title: planTitle, data: filteredData };
    try {
      const res = await appendBatchToPlan(tripPlanId, trimmedBatch);
      for (const pid of res.placeIds) newlyLinked.add(pid);
      for (const day of filteredData) {
        for (const p of day.places) allPlaceNames.add(p.name);
      }
      console.log(`[fill][retry ${attempt}] linked +${res.placeIds.length} place(s)`);
    } catch (e) {
      console.warn(`[fill][retry ${attempt}] append failed:`, String(e));
    }

    counts = await countByDay();
    shortDays = computeShortDays(counts);
  }

  if (shortDays.length > 0) {
    console.warn(`[fill] gave up after retries — ${shortDays.length} day(s) still under min: ${shortDays.map(s => `d${s.day}(${counts[s.day]})`).join(", ")}`);
  } else {
    console.log(`[fill] all days satisfied after AI retries`);
  }

  return { placeIds: Array.from(newlyLinked) };
}

// ── Inline enrichment ────────────────────────────────────────
async function enrichPlacesInline(placeIds: string[], tripPlanId: string) {
  const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);
  const storageBaseUrl = `${SUPABASE_URL}/storage/v1/object/public/images`;
  const CONCURRENCY = 3;

  // Resolve locationCtx + city center once per plan (used for locationBias).
  let cityCenter: CityCenter | null = null;
  let planLocCtx: LocationContext | null = null;
  try {
    const { data: plan } = await supabase
      .from("trip_plans")
      .select("location, location_type, location_radius_km")
      .eq("id", tripPlanId)
      .single();
    if (plan?.location) {
      planLocCtx = {
        type: (plan.location_type as LocationType) || (plan.location as any).type || "unknown",
        city: (plan.location as any).city,
        region: (plan.location as any).region,
        country: (plan.location as any).country,
        continent: (plan.location as any).continent,
      };
      cityCenter = await resolveCityCenter(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, planLocCtx);
    }
  } catch (e) {
    console.warn("[enrich] could not resolve plan location:", String(e));
  }

  // Process places in batches of CONCURRENCY
  for (let i = 0; i < placeIds.length; i += CONCURRENCY) {
    const batch = placeIds.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map(pid => enrichSinglePlace(supabase, pid, storageBaseUrl, cityCenter, planLocCtx)));
  }

  // Set trip plan cover photo
  await setTripPlanCover(supabase, tripPlanId, storageBaseUrl);
}

async function enrichSinglePlace(
  supabase: any,
  placeId: string,
  storageBaseUrl: string,
  cityCenter?: CityCenter | null,
  planLocCtx?: LocationContext | null,
) {
  try {
    const { data: place } = await supabase
      .from("places")
      .select("*")
      .eq("id", placeId)
      .single();

    if (!place) {
      console.log(`[enrich] Place ${placeId} not found, skipping`);
      return;
    }

    // RULE: place in DB with google_place_id + photos = source of truth.
    // We never re-fetch from Google. No auto-refresh of rating/hours/photos.
    if (place.google_place_id && place.photos && place.photos.length > 0) {
      console.log(`[enrich] Skipping "${place.name}" (already in DB — trusted source)`);
      return;
    }

    // Find place — SerpAPI-first with Google fallback
    const { resolvePlaceId, resolvePlaceDetails, resolvePhotoUrls } = await import("../_shared/placeEnrichment.ts");
    const ctxBits = [planLocCtx?.city, planLocCtx?.region, planLocCtx?.country].filter(Boolean).join(", ");
    const baseQuery = ctxBits ? `${place.name}, ${ctxBits}` : `${place.name} ${place.address || ""}`.trim();
    const bias = buildLocationBias(cityCenter ?? null);
    const found = await resolvePlaceId(baseQuery, {
      lat: cityCenter?.lat,
      lng: cityCenter?.lng,
      locationBiasQuery: bias || undefined,
    });

    if (!found?.place_id) {
      console.warn(`[enrich] No result for "${baseQuery}"`);
      return;
    }

    const googlePlaceId = found.place_id;

    // Check if another place already has this google_place_id
    const { data: existingWithGpid } = await supabase
      .from("places")
      .select("id, name, photos")
      .eq("google_place_id", googlePlaceId)
      .neq("id", placeId)
      .maybeSingle();

    if (existingWithGpid) {
      console.log(`[enrich] google_place_id ${googlePlaceId} already belongs to "${existingWithGpid.name}" (${existingWithGpid.id}). Repointing trip_plan_places...`);
      await supabase
        .from("trip_plan_places")
        .update({ place_id: existingWithGpid.id })
        .eq("place_id", placeId);
      await supabase.from("places").delete().eq("id", placeId);
      console.log(`[enrich] ✅ Merged duplicate "${place.name}" -> "${existingWithGpid.name}"`);
      return;
    }

    // Details: English only. RU/ES filled later by translate-plan via Lovable AI.
    // Stage 2: try persistent google_places_cache first (135-day TTL).
    let mainDetails: any = null;
    let detailsFromCache = false;
    try {
      const { getCachedPlaceDetails } = await import("../_shared/placesCache.ts");
      const cached = await getCachedPlaceDetails(googlePlaceId);
      if (cached?.data) {
        mainDetails = cached.data;
        detailsFromCache = true;
      }
    } catch (err) {
      console.warn(`[enrich] persistent cache lookup failed:`, String(err));
    }
    if (!mainDetails) {
      mainDetails = await resolvePlaceDetails(googlePlaceId, "en");
    }
    const multilingual: any = place.multilingual || {};
    if (mainDetails) {
      multilingual.en = {
        name: mainDetails.name || place.name,
        address: mainDetails.formatted_address || "",
        description: mainDetails.editorial_summary?.overview || multilingual.en?.description || "",
      };
      if (detailsFromCache) console.log(`[enrich] ✅ Place Details cache HIT for "${place.name}"`);
    }

    if (!mainDetails) {
      console.warn(`[enrich] Details failed for "${place.name}"`);
      return;
    }

    // Photos: SerpAPI gallery preferred, falls back to Google photo_reference URLs.
    const { maxPhotosForTypes } = await import("../_shared/photoLimits.ts");
    const photoLimit = maxPhotosForTypes(mainDetails.types);
    // The persistent cache strips `photos`; when we have none, fetch fresh
    // details (SerpAPI → Google Places New) so the Google fallback has references.
    let googlePhotos = mainDetails.photos ?? null;
    if ((!googlePhotos || googlePhotos.length === 0) && !found.data_id) {
      try {
        const fresh = await resolvePlaceDetails(googlePlaceId, "en");
        googlePhotos = fresh?.photos ?? null;
      } catch (e) { console.warn(`[enrich] fresh details for photos failed:`, String(e)); }
    }
    let sourceUrls: string[] = await resolvePhotoUrls({
      dataId: found.data_id ?? null,
      thumbnail: found.thumbnail ?? null,
      googlePhotos,
      limit: photoLimit,
    });
    if (sourceUrls.length === 0 && googlePhotos == null) {
      try {
        const fresh = await resolvePlaceDetails(googlePlaceId, "en");
        if (fresh?.photos?.length) {
          sourceUrls = await resolvePhotoUrls({ dataId: null, thumbnail: null, googlePhotos: fresh.photos, limit: photoLimit });
        }
      } catch { /* ignore */ }
    }
    if (sourceUrls.length === 0) {
      const ctx = [planLocCtx?.city, planLocCtx?.country].filter(Boolean).join(" ");
      sourceUrls = await findWikimediaPhotoUrls(mainDetails.name || place.name, ctx, Math.min(photoLimit, 3));
      if (sourceUrls.length) console.log(`[enrich] Wikimedia fallback: ${sourceUrls.length} photos for "${place.name}"`);
    }
    const photoUrls = await Promise.all(
      sourceUrls.map(async (photoUrl: string, idx: number) => {
        try {
          const photoRes = await fetch(photoUrl, { headers: { "User-Agent": "PlanVia/1.0 (https://yourplanvia.com)" } });
          if (!photoRes.ok) return null;
          const ct = photoRes.headers.get("content-type") || "image/jpeg";
          if (!ct.startsWith("image/")) return null;
          const ext = ct.includes("png") ? "png" : "jpg";
          const blob = await photoRes.blob();
          const buffer = new Uint8Array(await blob.arrayBuffer());
          const fileName = `places/${placeId}/${idx + 1}.${ext}`;
          await supabase.storage.from("images").upload(fileName, buffer, { contentType: ct, upsert: true });
          return `${storageBaseUrl}/${fileName}`;
        } catch { return null; }
      })
    );
    const validPhotos = photoUrls.filter(Boolean) as string[];

    const finalLat = mainDetails.geometry?.location?.lat || place.latitude;
    const finalLng = mainDetails.geometry?.location?.lng || place.longitude;
    const finalAddress = mainDetails.formatted_address || place.address;
    const finalName = mainDetails.name || place.name;
    const finalTypes = mainDetails.types || place.types || [];

    const updateData: any = {
      google_place_id: googlePlaceId,
      latitude: finalLat,
      longitude: finalLng,
      phone: mainDetails.formatted_phone_number || place.phone,
      website: mainDetails.website || place.website,
      rating: mainDetails.rating || place.rating,
      types: finalTypes,
      multilingual,
      address: finalAddress,
      name: finalName,
      needs_geocoding: false,
    };
    if (validPhotos.length > 0) updateData.photos = validPhotos;

    await supabase.from("places").update(updateData).eq("id", placeId);
    console.log(`[enrich] ✅ "${place.name}" enriched with ${validPhotos.length} photos`);

    // Side-effect: feed the long-term backup_places pool with this validated place.
    // Skip restaurants/cafes (too volatile, not useful as backup attractions).
    const isRepeatable = isRepeatablePlace(finalName, finalTypes);
    if (!isRepeatable) {
      const components = (mainDetails.address_components || []) as Array<{ long_name: string; short_name: string; types: string[] }>;
      const countryComp = components.find((c) => c.types?.includes("country"));
      const cityComp = components.find((c) =>
        c.types?.includes("locality") ||
        c.types?.includes("postal_town") ||
        c.types?.includes("administrative_area_level_2")
      );
      // Best-effort fire-and-forget — don't await to keep enrichment latency unchanged.
      upsertBackupPlace(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!, {
        google_place_id: googlePlaceId,
        name: finalName,
        address: finalAddress,
        latitude: finalLat,
        longitude: finalLng,
        city: cityComp?.long_name || planLocCtx?.city || null,
        country: countryComp?.long_name || planLocCtx?.country || null,
        country_code: countryComp?.short_name?.toUpperCase() || null,
        types: finalTypes,
        rating: mainDetails.rating ?? null,
        photos: validPhotos,
        place_details: { source: "ai-trip-planner-enrich", ts: new Date().toISOString() },
      }).catch(() => { /* swallow */ });
    }
  } catch (err) {
    console.warn(`[enrich] Error for ${placeId}:`, err.message);
  }
}

async function findWikimediaPhotoUrls(name: string, ctx: string, limit: number): Promise<string[]> {
  const queries = [...new Set([ctx ? `${name} ${ctx}` : name, name])];
  for (const q of queries) {
    try {
      const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=${limit * 2}&gsrsearch=${encodeURIComponent(q)}&prop=imageinfo&iiprop=url|mime&iiurlwidth=1200&origin=*`;
      const res = await fetch(url, { headers: { "User-Agent": "PlanVia/1.0 (https://yourplanvia.com)" } });
      if (!res.ok) continue;
      const json = await res.json();
      const pages = Object.values(json?.query?.pages ?? {}) as any[];
      const urls = pages
        .map((p) => p.imageinfo?.[0])
        .filter((ii) => ii && /image\/(jpeg|png|webp)/.test(ii.mime || ""))
        .map((ii) => ii.thumburl || ii.url)
        .filter(Boolean)
        .slice(0, limit);
      if (urls.length) return urls;
    } catch (e) { console.warn(`[enrich] Wikimedia search failed:`, String(e)); }
  }
  return [];
}

async function setTripPlanCover(supabase: any, tripPlanId: string, storageBaseUrl: string) {
  try {
    // Skip if cover already set
    const { data: planRow } = await supabase
      .from("trip_plans")
      .select("photos")
      .eq("id", tripPlanId)
      .single();
    if (planRow?.photos && planRow.photos.length > 0) {
      console.log(`[cover] Plan ${tripPlanId} already has cover, skipping`);
      return;
    }

    // Pick cover from the first 5 attractions of the plan, EXCLUDING food/drink venues.
    const EXCLUDE_TYPES = new Set([
      "restaurant", "cafe", "bar", "pub", "night_club", "food", "meal_takeaway", "meal_delivery", "bakery",
    ]);

    const { data: firstFive } = await supabase
      .from("trip_plan_places")
      .select("day_number, order_number, places(id, name, types, photos)")
      .eq("trip_plan_id", tripPlanId)
      .order("day_number")
      .order("order_number")
      .limit(5);

    if (!firstFive || firstFive.length === 0) {
      console.log(`[cover] Plan ${tripPlanId}: no places found`);
      return;
    }

    const candidate = (firstFive as any[]).find((row) => {
      const p = row.places;
      if (!p) return false;
      const types: string[] = p.types || [];
      const isExcluded = types.some((t) => EXCLUDE_TYPES.has(t));
      if (isExcluded) return false;
      return Array.isArray(p.photos) && p.photos.length > 0;
    });

    if (!candidate?.places) {
      console.log(`[cover] Plan ${tripPlanId}: no eligible attraction with photos in first 5 places`);
      return;
    }

    const place = candidate.places as any;
    const sourcePhotos: string[] = (place.photos || []).slice(0, 3);
    console.log(`[cover] Plan ${tripPlanId}: using "${place.name}" (${sourcePhotos.length} photos)`);

    // Copy each photo into trip_plans/<id>/ folder of Storage. If already a Storage URL, just reuse.
    const finalUrls: string[] = [];
    for (let i = 0; i < sourcePhotos.length; i++) {
      const src = sourcePhotos[i];
      try {
        if (src.includes("/storage/v1/object/public/images/")) {
          // Already in our storage — reuse directly
          finalUrls.push(src);
          continue;
        }
        // External URL (e.g. Google Places) — download & re-upload
        const res = await fetch(src);
        if (!res.ok) continue;
        const ct = res.headers.get("content-type") || "image/jpeg";
        const ext = ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : "jpg";
        const buffer = new Uint8Array(await (await res.blob()).arrayBuffer());
        const fileName = `trip_plans/${tripPlanId}/${i + 1}.${ext}`;
        const { error: upErr } = await supabase.storage
          .from("images")
          .upload(fileName, buffer, { contentType: ct, upsert: true });
        if (upErr) {
          console.warn(`[cover] upload failed: ${upErr.message}`);
          continue;
        }
        finalUrls.push(`${storageBaseUrl}/${fileName}`);
      } catch (e) {
        console.warn(`[cover] photo ${i} error:`, (e as Error).message);
      }
    }

    if (finalUrls.length > 0) {
      await supabase.from("trip_plans").update({ photos: finalUrls }).eq("id", tripPlanId);
      console.log(`[cover] ✅ Trip plan cover set with ${finalUrls.length} photos from "${place.name}"`);
    } else {
      console.warn(`[cover] No photos could be uploaded for plan ${tripPlanId}`);
    }
  } catch (err) {
    console.warn("[cover] Error:", (err as Error).message);
  }
}

// ── Replace places without photos after enrichment ───────────
async function replacePlacesWithoutPhotos(tripPlanId: string, originalPlan: any, language: string) {
  if (!LOVABLE_API_KEY) return;
  
  const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!);
  const storageBaseUrl = `${SUPABASE_URL}/storage/v1/object/public/images`;

  // Find places in this plan that have no photos
  const { data: links } = await supabase
    .from("trip_plan_places")
    .select("id, place_id, day_number, order_number, places(id, name, photos, google_place_id)")
    .eq("trip_plan_id", tripPlanId);

  if (!links) return;

  const placesWithoutPhotos = links.filter((l: any) => {
    const p = l.places;
    return p && (!p.photos || p.photos.length === 0);
  });

  if (placesWithoutPhotos.length === 0) {
    console.log("[replace] All places have photos, no replacement needed");
    return;
  }

  console.log(`[replace] ${placesWithoutPhotos.length} places without photos, requesting AI replacements...`);

  // Collect all place names in the plan (to avoid duplicates)
  const allPlaceNames = links.map((l: any) => l.places?.name).filter(Boolean);
  const destination = originalPlan.title || "";
  const langName = { ru: "Russian", en: "English", es: "Spanish" }[language] || "English";

  // Ask AI for replacements for all problematic places at once
  const placesToReplace = placesWithoutPhotos.map((l: any) => ({
    linkId: l.id,
    placeId: l.places.id,
    name: l.places.name,
    dayNumber: l.day_number,
    orderNumber: l.order_number,
  }));

  const prompt = `I have a travel plan "${destination}". The following places could not be found on Google Maps or have no photos available. For each place, suggest a REPLACEMENT — a real, well-known, popular alternative in the same city/area that definitely exists on Google Maps and has photos.

Places to replace:
${placesToReplace.map((p, i) => `${i + 1}. "${p.name}" (day ${p.dayNumber})`).join("\n")}

Existing places in the plan (do NOT suggest these):
${allPlaceNames.join(", ")}

Requirements:
- Each replacement must be a REAL place that exists on Google Maps
- Replacements should be similar in type (if original was a restaurant, suggest a restaurant; if a landmark, suggest a landmark)
- All text must be in ${langName}
- Respond ONLY with a JSON array, one object per replacement:
[{"original_name":"...","replacement_name":"Exact real place name","types":["tourist_attraction"],"description":"Short 1-sentence description"}]`;

  try {
    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-3-flash-preview",
        messages: [
          { role: "system", content: "You are a travel expert. Respond ONLY with valid JSON, no markdown, no extra text." },
          { role: "user", content: prompt },
        ],
      }),
    });

    if (!response.ok) {
      console.warn(`[replace] AI request failed: ${response.status}`);
      return;
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content || "";
    
    let replacements: any[] = [];
    try {
      const jsonMatch = content.match(/\[[\s\S]*\]/);
      if (jsonMatch) replacements = JSON.parse(jsonMatch[0]);
    } catch {
      console.warn("[replace] Failed to parse AI replacement response");
      return;
    }

    if (!Array.isArray(replacements) || replacements.length === 0) {
      console.warn("[replace] AI returned no replacements");
      return;
    }

    // Process each replacement
    for (const repl of replacements) {
      const originalEntry = placesToReplace.find(p => p.name === repl.original_name);
      if (!originalEntry) continue;

      console.log(`[replace] Replacing "${repl.original_name}" -> "${repl.replacement_name}"`);

      // Check if replacement place already exists in DB
      const { data: existing } = await supabase
        .from("places")
        .select("id")
        .eq("name", repl.replacement_name)
        .maybeSingle();

      let newPlaceId: string;

      if (existing) {
        newPlaceId = existing.id;
      } else {
        // Create new place
        let lat: number | null = null;
        let lng: number | null = null;
        if (GOOGLE_PLACES_API_KEY) {
          const coords = await geocodePlace(repl.replacement_name, destination);
          if (coords) { lat = coords.lat; lng = coords.lng; }
        }

        const { data: newPlace, error } = await supabase
          .from("places")
          .insert({
            name: repl.replacement_name,
            types: repl.types || [],
            description: repl.description || "",
            latitude: lat,
            longitude: lng,
            needs_geocoding: !lat,
          })
          .select()
          .single();

        if (error || !newPlace) {
          console.warn(`[replace] Failed to create replacement place: ${error?.message}`);
          continue;
        }
        newPlaceId = newPlace.id;
      }

      // Update trip_plan_places to point to new place
      await supabase
        .from("trip_plan_places")
        .update({ place_id: newPlaceId })
        .eq("id", originalEntry.linkId);

      // Delete old place if no other plan uses it
      const { data: otherLinks } = await supabase
        .from("trip_plan_places")
        .select("id")
        .eq("place_id", originalEntry.placeId)
        .limit(1);

      if (!otherLinks || otherLinks.length === 0) {
        await supabase.from("places").delete().eq("id", originalEntry.placeId);
        console.log(`[replace] Deleted orphan place "${repl.original_name}"`);
      }

      // Enrich the new place
      try {
        await enrichSinglePlace(supabase, newPlaceId, storageBaseUrl);
      } catch (e) {
        console.warn(`[replace] Enrichment of replacement failed: ${e}`);
      }

      console.log(`[replace] ✅ Replaced "${repl.original_name}" -> "${repl.replacement_name}"`);
    }
  } catch (err) {
    console.error("[replace] Replacement error:", err);
  }
}
