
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
    const { filters, aiModel = "openai" } = await req.json();
    console.log("Received trip filters:", filters, "model:", aiModel);

    const prompt = formatTripPlanningPrompt(filters);
    
    let aiResponse;
    if (aiModel === "dashscope" && DASHSCOPE_API_KEY) {
      aiResponse = await callDashScope(prompt);
    } else {
      aiResponse = await callOpenAI(prompt);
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

    const savedTripPlan = await saveTripPlanToDatabase(parsedContent);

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

// ── OpenAI GPT ──────────────────────────────────────────────
async function callOpenAI(prompt: string) {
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
        {
          role: "system",
          content: "Ты профессиональный планировщик путешествий. Отвечай ТОЛЬКО в валидном JSON формате, без дополнительного текста, без markdown блоков."
        },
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
async function callDashScope(prompt: string) {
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
          { role: "system", content: "Ты профессиональный планировщик путешествий. Отвечай ТОЛЬКО в валидном JSON формате, без дополнительного текста." },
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
function formatTripPlanningPrompt(filters: any) {
  const destinations = typeof filters.destinations === 'string'
    ? filters.destinations
    : (filters.destinations?.join(", ") || "любое интересное место");
  const activities = filters.activities?.join(", ") || "различные";
  const duration = getDurationInDays(filters.duration?.[0] || "week");
  const budget = filters.budget?.join(", ") || "средний";

  return `
Составь план поездки в "${destinations}". В план поездки нужно включить интересные достопримечательности и активности по темам: ${activities}. 

Требования:
- По 2-3 активности в день (кратко, без длинных описаний)
- Одну из активностей сделать рестораном или кафе
- Всего дней в плане: ${duration}
- Бюджет: ${budget}
- Описания мест делай короткими (1-2 предложения)

ОБЯЗАТЕЛЬНО отвечай ТОЛЬКО в JSON формате, без дополнительного текста. Используй точно эту структуру:

{
  "image": ["url1", "url2"],
  "type": "plan",
  "multilingual": {
    "ru": {
      "title": "Название плана поездки",
      "description": "Краткое описание поездки"
    },
    "en": {
      "title": "Trip plan title",
      "description": "Brief trip description"
    },
    "es": {
      "title": "Título del plan de viaje",
      "description": "Breve descripción del viaje"
    }
  },
  "data": [
    {
      "day": 1,
      "places": [
        {
          "google_place_id": "место_id_если_известно",
          "name": "Название места",
          "address": "Адрес места",
          "latitude": 0,
          "longitude": 0,
          "phone": "телефон",
          "website": "сайт",
          "rating": 4.5,
          "types": ["tourist_attraction", "restaurant"],
          "photos": ["фото_url"],
          "description": "Описание места",
          "place_details": {},
          "multilingual": {
            "ru": {
              "title": "Название на русском",
              "description": "Описание на русском"
            },
            "en": {
              "title": "Name in English",
              "description": "Description in English"
            },
            "es": {
              "title": "Nombre en español",
              "description": "Descripción en español"
            }
          }
        }
      ]
    }
  ]
}

Убедись, что JSON валидный и содержит все необходимые поля. Для каждого дня создай отдельный объект с номером дня и списком мест.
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
async function saveTripPlanToDatabase(tripPlanData: any) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase configuration is missing");
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  const { data: tripPlan, error: tripPlanError } = await supabase
    .from('trip_plans')
    .insert({
      name: tripPlanData.multilingual?.ru?.title || 'AI Generated Trip Plan',
      description: tripPlanData.multilingual?.ru?.description || '',
      multilingual: tripPlanData.multilingual,
      photos: tripPlanData.image || []
    })
    .select()
    .single();

  if (tripPlanError) throw new Error(`Failed to create trip plan: ${tripPlanError.message}`);
  console.log("Created trip plan:", tripPlan.id);

  // Log all places per day for debugging duplicates
  for (const dayData of tripPlanData.data || []) {
    const placeNames = dayData.places.map((p: any) => p.name);
    console.log(`Day ${dayData.day} places (${placeNames.length}):`, placeNames.join(" | "));
  }

  // Track seen place_ids to detect duplicates across days
  const seenPlaces = new Map<string, number[]>(); // placeId -> [day numbers]
  const allPlaceIds = new Set<string>(); // collect unique place IDs for enrichment

  for (const dayData of tripPlanData.data || []) {
    for (let i = 0; i < dayData.places.length; i++) {
      const placeData = dayData.places[i];

      // AI-generated google_place_ids are always fake/unreliable — always set to null
      // Real google_place_ids should be resolved via Google Places API separately
      const googlePlaceId = null;

      // Try to find existing place by name first (unique constraint on name)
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
          // If duplicate name, try to find existing and use it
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
