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

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { planId, planIds } = await req.json();
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Support single or batch
    const ids: string[] = planIds || (planId ? [planId] : []);
    if (ids.length === 0) {
      return json({ error: "planId or planIds required" }, 400);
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

    return json({ success: true, translated, skipped, total: ids.length, results });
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

async function translatePlan(supabase: any, planId: string) {
  // Fetch plan
  const { data: plan, error } = await supabase
    .from("trip_plans")
    .select("id, name, description, multilingual")
    .eq("id", planId)
    .single();

  if (error || !plan) throw new Error(`Plan not found: ${planId}`);

  const existing = plan.multilingual || {};
  const existingLangs = Object.keys(existing).filter(
    lang => existing[lang]?.name
  );

  // Find missing languages
  const missingLangs = TARGET_LANGS.filter(lang => !existingLangs.includes(lang));

  if (missingLangs.length === 0) {
    console.log(`[translate] Plan ${planId} already has all translations`);
    return { status: "skipped", existingLangs };
  }

  // Determine source text
  const sourceName = plan.name;
  const sourceDesc = plan.description || "";

  console.log(`[translate] Translating plan "${sourceName}" to [${missingLangs.join(", ")}]`);

  const langNames: Record<string, string> = {
    en: "English",
    es: "Spanish",
    ru: "Russian",
  };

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

  // Clean markdown code blocks if present
  content = content.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();

  let translations: Record<string, { name: string; description?: string }>;
  try {
    translations = JSON.parse(content);
  } catch {
    console.error("[translate] Failed to parse AI response:", content);
    throw new Error("Failed to parse translation response");
  }

  // Merge with existing multilingual data
  const updatedMultilingual = { ...existing };
  for (const lang of missingLangs) {
    if (translations[lang]?.name) {
      updatedMultilingual[lang] = {
        name: translations[lang].name,
        description: translations[lang].description || sourceDesc,
      };
    }
  }

  // Save
  const { error: updateError } = await supabase
    .from("trip_plans")
    .update({ multilingual: updatedMultilingual })
    .eq("id", planId);

  if (updateError) throw new Error(`DB update failed: ${updateError.message}`);

  const newLangs = Object.keys(updatedMultilingual);
  console.log(`[translate] ✅ Plan "${sourceName}" now has: [${newLangs.join(", ")}]`);

  return { status: "translated", langs: newLangs };
}
