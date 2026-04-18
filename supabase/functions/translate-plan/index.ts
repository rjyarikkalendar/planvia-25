import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;

const TARGET_LANGS = ["en", "es", "ru"];
const AI_GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const langNames: Record<string, string> = {
  en: "English",
  es: "Spanish",
  ru: "Russian",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { planId, planIds, placeIds } = body || {};
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // ── Mode 1: translate places ───────────────────────────────
    if (Array.isArray(placeIds) && placeIds.length > 0) {
      const result = await translatePlaces(supabase, placeIds);
      return json({ success: true, mode: "places", ...result });
    }

    // ── Mode 2: translate plan(s) ──────────────────────────────
    const ids: string[] = planIds || (planId ? [planId] : []);
    if (ids.length === 0) {
      return json({ error: "planId, planIds or placeIds required" }, 400);
    }

    const results: any[] = [];
    for (const id of ids) {
      try {
        const result = await translatePlan(supabase, id);
        results.push({ id, ...result });
      } catch (err) {
        console.error(`[translate] Error for plan ${id}:`, err);
        results.push({ id, status: "error", error: String(err.message || err) });
      }
    }

    const translated = results.filter(r => r.status === "translated").length;
    const skipped = results.filter(r => r.status === "skipped").length;
    return json({ success: true, mode: "plan", translated, skipped, total: ids.length, results });
  } catch (error) {
    console.error("[translate-plan] Error:", error);
    return json({ error: error.message }, 500);
  }
});

function json(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// ───────────────────────────────────────────────────────────
// PLACES translation
// ───────────────────────────────────────────────────────────
async function translatePlaces(supabase: any, placeIds: string[]) {
  const uniqueIds = Array.from(new Set(placeIds.filter(Boolean)));
  if (uniqueIds.length === 0) return { translated: 0, skipped: 0, total: 0 };

  // Fetch places
  const { data: places, error } = await supabase
    .from("places")
    .select("id, name, address, description, multilingual")
    .in("id", uniqueIds);

  if (error) throw new Error(`Fetch places failed: ${error.message}`);
  if (!places || places.length === 0) return { translated: 0, skipped: 0, total: 0 };

  // Filter places needing translation: missing any target lang OR translated
  // value contains Cyrillic where it shouldn't (lazy "no-op" translation by AI).
  const needsTranslation = places.filter((p: any) => {
    const ml = p.multilingual || {};
    return TARGET_LANGS.some((lang) => {
      const t = ml?.[lang];
      if (!t?.name) return true;
      // EN/ES should not contain Cyrillic
      if ((lang === "en" || lang === "es") && /[А-Яа-яЁё]/.test(String(t.name))) return true;
      return false;
    });
  });

  if (needsTranslation.length === 0) {
    console.log("[translate/places] All places have valid translations, skipping");
    return { translated: 0, skipped: places.length, total: places.length };
  }

  console.log(`[translate/places] Translating ${needsTranslation.length}/${places.length} places`);

  // Process in chunks of 8 places per AI call (keeps prompt small + reliable JSON)
  const CHUNK = 8;
  let translatedCount = 0;
  for (let i = 0; i < needsTranslation.length; i += CHUNK) {
    const chunk = needsTranslation.slice(i, i + CHUNK);
    try {
      const updates = await translatePlaceChunk(chunk);
      // Persist
      for (const u of updates) {
        const { error: upErr } = await supabase
          .from("places")
          .update({ multilingual: u.multilingual })
          .eq("id", u.id);
        if (upErr) {
          console.warn(`[translate/places] Update failed for ${u.id}:`, upErr.message);
        } else {
          translatedCount++;
        }
      }
    } catch (err) {
      console.error(`[translate/places] Chunk failed:`, err instanceof Error ? err.message : String(err));
    }
  }

  return { translated: translatedCount, skipped: places.length - needsTranslation.length, total: places.length };
}

async function translatePlaceChunk(places: any[]) {
  // Build a compact prompt
  const items = places.map((p, idx) => ({
    idx,
    id: p.id,
    name: p.name,
    address: p.address || "",
    description: p.description || "",
    existing: p.multilingual || {},
  }));

  const prompt = `You are a professional travel translator. For each place below, produce translations of name, address, and description into English (en), Spanish (es), and Russian (ru).

Rules:
- Use the OFFICIAL/COMMONLY USED localized name in each language (e.g. "Красная площадь" -> en: "Red Square", es: "Plaza Roja"). NEVER leave a name in the source script if a real translation/transliteration exists.
- For English and Spanish, names MUST NOT contain Cyrillic characters — transliterate or use the official English/Spanish name.
- Address translation: translate generic words (street, square, museum) and use established city/country names; keep proper nouns where appropriate.
- Description: a short 1-2 sentence travel-friendly description in each language.
- Return ONLY valid JSON, no markdown.

Input places:
${JSON.stringify(items.map(i => ({ idx: i.idx, name: i.name, address: i.address, description: i.description })), null, 2)}

Output schema:
{
  "places": [
    {
      "idx": 0,
      "en": { "name": "...", "address": "...", "description": "..." },
      "es": { "name": "...", "address": "...", "description": "..." },
      "ru": { "name": "...", "address": "...", "description": "..." }
    }
  ]
}`;

  const response = await fetch(AI_GATEWAY_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-3-flash-preview",
      messages: [
        { role: "system", content: "You are a professional travel translator. Output strictly valid JSON, no markdown." },
        { role: "user", content: prompt },
      ],
      temperature: 0.2,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    if (response.status === 429) throw new Error("Rate limited");
    if (response.status === 402) throw new Error("Credits exhausted");
    throw new Error(`AI Gateway ${response.status}: ${errText}`);
  }

  const data = await response.json();
  let content: string = data.choices?.[0]?.message?.content || "";
  content = content.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();

  let parsed: any;
  try { parsed = JSON.parse(content); }
  catch {
    // Try extracting first JSON object
    const m = content.match(/\{[\s\S]*\}/);
    if (m) parsed = JSON.parse(m[0]);
    else throw new Error("Failed to parse translation response");
  }

  const arr: any[] = Array.isArray(parsed?.places) ? parsed.places : [];
  const updates: { id: string; multilingual: any }[] = [];

  for (const entry of arr) {
    const item = items[entry.idx];
    if (!item) continue;
    const merged: any = { ...(item.existing || {}) };
    for (const lang of TARGET_LANGS) {
      const t = entry?.[lang];
      if (!t?.name) continue;
      // Reject "lazy" cyrillic for non-Russian
      if ((lang === "en" || lang === "es") && /[А-Яа-яЁё]/.test(String(t.name))) continue;
      merged[lang] = {
        name: t.name,
        address: t.address || merged?.[lang]?.address || item.address || null,
        description: t.description || merged?.[lang]?.description || item.description || null,
      };
    }
    updates.push({ id: item.id, multilingual: merged });
  }

  return updates;
}

// ───────────────────────────────────────────────────────────
// PLAN translation (original)
// ───────────────────────────────────────────────────────────
async function translatePlan(supabase: any, planId: string) {
  const { data: plan, error } = await supabase
    .from("trip_plans")
    .select("id, name, description, multilingual")
    .eq("id", planId)
    .single();

  if (error || !plan) throw new Error(`Plan not found: ${planId}`);

  const existing = plan.multilingual || {};
  const existingLangs = Object.keys(existing).filter(lang => existing[lang]?.name);
  const missingLangs = TARGET_LANGS.filter(lang => !existingLangs.includes(lang));

  if (missingLangs.length === 0) {
    console.log(`[translate] Plan ${planId} already has all translations`);
    return { status: "skipped", existingLangs };
  }

  const sourceName = plan.name;
  const sourceDesc = plan.description || "";

  console.log(`[translate] Translating plan "${sourceName}" to [${missingLangs.join(", ")}]`);

  const prompt = `Translate the following travel plan title and description to these languages: ${missingLangs.map(l => langNames[l]).join(", ")}.

Title: "${sourceName}"
Description: "${sourceDesc}"

Return a JSON object where keys are language codes (${missingLangs.join(", ")}) and values have "name" and "description" fields.
Example: {"en": {"name": "...", "description": "..."}, "es": {"name": "...", "description": "..."}}

IMPORTANT: Return ONLY valid JSON, no markdown, no extra text.`;

  const response = await fetch(AI_GATEWAY_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-3-flash-preview",
      messages: [
        { role: "system", content: "You are a professional translator. Return only valid JSON." },
        { role: "user", content: prompt },
      ],
      temperature: 0.2,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    if (response.status === 429) throw new Error("Rate limited, try again later");
    if (response.status === 402) throw new Error("Credits exhausted");
    throw new Error(`AI Gateway error ${response.status}: ${errText}`);
  }

  const data = await response.json();
  let content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("Empty AI response");

  content = content.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();

  let translations: Record<string, { name: string; description?: string }>;
  try {
    translations = JSON.parse(content);
  } catch {
    console.error("[translate] Failed to parse AI response:", content);
    throw new Error("Failed to parse translation response");
  }

  const updatedMultilingual = { ...existing };
  for (const lang of missingLangs) {
    if (translations[lang]?.name) {
      updatedMultilingual[lang] = {
        name: translations[lang].name,
        description: translations[lang].description || sourceDesc,
      };
    }
  }

  const { error: updateError } = await supabase
    .from("trip_plans")
    .update({ multilingual: updatedMultilingual })
    .eq("id", planId);

  if (updateError) throw new Error(`DB update failed: ${updateError.message}`);

  const newLangs = Object.keys(updatedMultilingual);
  console.log(`[translate] ✅ Plan "${sourceName}" now has: [${newLangs.join(", ")}]`);

  return { status: "translated", langs: newLangs };
}
