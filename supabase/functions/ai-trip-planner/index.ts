
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
const DASHSCOPE_API_KEY = Deno.env.get("DASHSCOPE_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { filters, aiModel = "openai", language = "en", userId } = await req.json();
    console.log("Received trip filters:", filters, "model:", aiModel, "language:", language, "userId:", userId);

    const prompt = formatTripPlanningPrompt(filters, language);
    
    let aiResponse;
    if (aiModel === "dashscope" && DASHSCOPE_API_KEY) {
      aiResponse = await callDashScope(prompt, language);
    } else {
      aiResponse = await callOpenAI(prompt, language);
    }

    if (!aiResponse.success) {
      return new Response(JSON.stringify(aiResponse), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Ensure content is parsed JSON, not a string
    let parsedContent = aiResponse.content;
    if (typeof parsedContent === "string") {
      console.log("Content is a string, attempting to parse...");
      try {
        parsedContent = JSON.parse(parsedContent);
      } catch (e) {
        console.error("Failed to parse AI response string:", e);
        return new Response(JSON.stringify({ 
          success: false, 
          error: "Failed to parse AI response as JSON" 
        }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Validate plan is not empty
    if (!parsedContent?.data || !Array.isArray(parsedContent.data) || parsedContent.data.length === 0) {
      console.error("AI returned empty plan:", JSON.stringify(parsedContent).substring(0, 200));
      return new Response(JSON.stringify({ 
        success: false, 
        error: "AI generated an empty trip plan. Please try again." 
      }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const savedTripPlan = await saveTripPlanToDatabase(parsedContent, userId, language);

    return new Response(JSON.stringify({
      success: true,
      content: parsedContent,
      tripPlanId: savedTripPlan.tripPlanId,
      placeIds: savedTripPlan.placeIds,
      model: aiResponse.model,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in AI trip planner function:", error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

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

// ── Prompt ───────────────────────────────────────────────────
function formatTripPlanningPrompt(filters: any, language: string) {
  const destinations = typeof filters.destinations === 'string'
    ? filters.destinations
    : (filters.destinations?.join(", ") || "any interesting place");
  const activities = filters.activities?.join(", ") || "various";
  const duration = getDurationInDays(filters.duration?.[0] || "week");
  const budget = filters.budget?.join(", ") || "medium";

  const langName = { ru: "Russian", en: "English", es: "Spanish" }[language] || "English";

  return `
Create a trip plan to "${destinations}". Include interesting attractions and activities on these themes: ${activities}.

Requirements:
- 3 to 5 places per day (mix of attractions, restaurants/cafes, and experiences)
- Each day MUST have exactly 1 restaurant or cafe
- The remaining 2-4 places should be: museums, landmarks, parks, markets, attractions, aquariums, zoos, viewpoints, neighborhoods, etc.
- IMPORTANT: Unique attractions rule — museums, landmarks, parks, markets, attractions, aquariums, zoos and similar sightseeing places MUST NOT repeat across different days. Each such place should appear only once in the entire plan. Beaches and restaurants/cafes CAN repeat.
- Total days in plan: ${duration}
- Budget level: ${budget}
- Keep descriptions short (1-2 sentences)
- The plan title should clearly describe the trip (e.g. "7 days in Madrid: Culture & Food")

ALL text content (title, description, place names, place descriptions, addresses) MUST be in ${langName} language.

Respond ONLY in JSON format using exactly this structure:

{
  "title": "Trip plan title in ${langName}",
  "description": "Brief trip description in ${langName}",
  "image": [],
  "type": "plan",
  "data": [
    {
      "day": 1,
      "places": [
        {
          "name": "Place name in ${langName}",
          "address": "Place address",
          "latitude": 0.0,
          "longitude": 0.0,
          "phone": "",
          "website": "",
          "rating": 4.5,
          "types": ["tourist_attraction"],
          "photos": [],
          "description": "Short description in ${langName}",
          "place_details": {}
        }
      ]
    }
  ]
}

Make sure JSON is valid and contains all required fields. Create a separate object for each day with the day number and list of places.
`;
}

function getDurationInDays(duration: string): number {
  switch (duration) {
    case "weekend": return 2;
    case "week": return 7;
    case "twoweeks": return 14;
    case "month": return 30;
    default: return 7;
  }
}

// ── Database ─────────────────────────────────────────────────
async function saveTripPlanToDatabase(tripPlanData: any, userId: string | null, language: string) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase configuration is missing");
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // Determine plan type based on user auth
  const isAuthenticated = !!userId;
  const access = isAuthenticated ? "PERSON" : "TEMPORARY";
  const expiresAt = isAuthenticated ? null : new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

  const planName = tripPlanData.title || tripPlanData.multilingual?.en?.title || tripPlanData.multilingual?.ru?.title || 'AI Generated Trip Plan';
  const planDescription = tripPlanData.description || tripPlanData.multilingual?.en?.description || tripPlanData.multilingual?.ru?.description || '';

  // Build multilingual from flat title/description for backward compat
  const multilingual = tripPlanData.multilingual || {};
  if (!multilingual[language]) {
    multilingual[language] = {
      name: tripPlanData.title || planName,
      description: tripPlanData.description || planDescription,
    };
  }

  const { data: tripPlan, error: tripPlanError } = await supabase
    .from('trip_plans')
    .insert({
      name: planName,
      description: planDescription,
      multilingual,
      photos: tripPlanData.image || [],
      access,
      user_id: userId || null,
      expires_at: expiresAt,
    })
    .select()
    .single();

  if (tripPlanError) throw new Error(`Failed to create trip plan: ${tripPlanError.message}`);
  console.log("Created trip plan:", tripPlan.id, "access:", access, "user_id:", userId);

  // Log all places per day for debugging duplicates
  for (const dayData of tripPlanData.data || []) {
    const placeNames = dayData.places.map((p: any) => p.name);
    console.log(`Day ${dayData.day} places (${placeNames.length}):`, placeNames.join(" | "));
  }

  // Track seen place_ids to detect duplicates across days
  const seenPlaces = new Map<string, number[]>();
  const allPlaceIds = new Set<string>();

  for (const dayData of tripPlanData.data || []) {
    for (let i = 0; i < dayData.places.length; i++) {
      const placeData = dayData.places[i];

      // Try to find existing place by name first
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
      } else {
        const { data: newPlace, error: placeError } = await supabase
          .from('places')
          .insert({
            google_place_id: null,
            name: placeData.name,
            address: placeData.address || '',
            latitude: placeData.latitude || null,
            longitude: placeData.longitude || null,
            phone: placeData.phone || null,
            website: placeData.website || null,
            rating: placeData.rating || null,
            types: placeData.types || [],
            photos: placeData.photos || [],
            description: placeData.description || '',
            place_details: placeData.place_details || {},
            multilingual: placeData.multilingual || null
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

      // Track duplicates
      const prevDays = seenPlaces.get(placeId);
      if (prevDays) {
        console.warn(`⚠️ Duplicate place "${placeData.name}" (id: ${placeId}) — already in days [${prevDays.join(",")}], now day ${dayData.day}`);
        prevDays.push(dayData.day);
      } else {
        seenPlaces.set(placeId, [dayData.day]);
      }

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
        console.error(`Failed to link place "${placeData.name}" (id: ${placeId}) to day ${dayData.day}: ${linkError.message}`);
        throw new Error(`Failed to link place "${placeData.name}": ${linkError.message}`);
      }
    }
  }

  return { tripPlanId: tripPlan.id, success: true, placeIds: Array.from(allPlaceIds) };
}
