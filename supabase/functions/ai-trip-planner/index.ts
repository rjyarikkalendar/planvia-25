
import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

// API keys from environment variables
const DASHSCOPE_API_KEY = Deno.env.get("DASHSCOPE_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

// CORS headers
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// DashScope API configuration
const API_VERSION = "v1";
const BASE_URL = "https://dashscope.aliyuncs.com";
const MODEL = "qwen2.5-max-plus";

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { filters } = await req.json();
    
    // Log the received filters for debugging
    console.log("Received trip filters:", filters);

    // Format the prompt based on the filters
    const prompt = formatTripPlanningPrompt(filters);
    
    // Call DashScope API
    const aiResponse = await callDashScope(prompt);

    if (!aiResponse.success) {
      return new Response(JSON.stringify(aiResponse), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Save the trip plan to database
    const savedTripPlan = await saveTripPlanToDatabase(aiResponse.content);

    return new Response(JSON.stringify({
      success: true,
      content: aiResponse.content,
      tripPlanId: savedTripPlan.tripPlanId,
      model: aiResponse.model,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error in AI trip planner function:", error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});

// Save trip plan and places to database
async function saveTripPlanToDatabase(tripPlanData: any) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase configuration is missing");
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    // Create trip plan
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

    if (tripPlanError) {
      console.error("Error creating trip plan:", tripPlanError);
      throw new Error(`Failed to create trip plan: ${tripPlanError.message}`);
    }

    console.log("Created trip plan:", tripPlan.id);

    // Process each day and its places
    for (const dayData of tripPlanData.data || []) {
      for (let placeIndex = 0; placeIndex < dayData.places.length; placeIndex++) {
        const placeData = dayData.places[placeIndex];
        
        // First, check if place already exists by name and address
        let { data: existingPlace } = await supabase
          .from('places')
          .select('id')
          .eq('name', placeData.name)
          .eq('address', placeData.address || '')
          .single();

        let placeId;

        if (existingPlace) {
          placeId = existingPlace.id;
          console.log("Using existing place:", placeId);
        } else {
          // Create new place
          const { data: newPlace, error: placeError } = await supabase
            .from('places')
            .insert({
              google_place_id: placeData.google_place_id || null,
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
            console.error("Error creating place:", placeError);
            throw new Error(`Failed to create place: ${placeError.message}`);
          }

          placeId = newPlace.id;
          console.log("Created new place:", placeId);
        }

        // Link place to trip plan
        const { error: linkError } = await supabase
          .from('trip_plan_places')
          .insert({
            trip_plan_id: tripPlan.id,
            place_id: placeId,
            day_number: dayData.day,
            order_number: placeIndex + 1
          });

        if (linkError) {
          console.error("Error linking place to trip plan:", linkError);
          throw new Error(`Failed to link place to trip plan: ${linkError.message}`);
        }
      }
    }

    return {
      tripPlanId: tripPlan.id,
      success: true
    };

  } catch (error) {
    console.error("Database operation failed:", error);
    throw error;
  }
}

// Format the trip planning prompt based on filters
function formatTripPlanningPrompt(filters: any) {
  // Handle destinations - can be formatted strings now
  const destinations = typeof filters.destinations === 'string' 
    ? filters.destinations 
    : (filters.destinations?.join(", ") || "любое интересное место");
    
  const activities = filters.activities?.join(", ") || "различные";
  const duration = getDurationInDays(filters.duration?.[0] || "week");
  const budget = filters.budget?.join(", ") || "средний";

  return `
Составь план поездки в "${destinations}". В план поездки нужно включить интересные достопримечательности и активности по темам: ${activities}. 

Требования:
- По 2-4 активности в день, чтобы можно было посетить их все за один день
- Добавлять ресторан или кафе в день как одну из активностей
- Всего дней в плане: ${duration}
- Активности основывать на бюджете: ${budget}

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
              "descripción": "Descripción en español"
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

// Convert duration filter to number of days
function getDurationInDays(duration: string): number {
  switch (duration) {
    case "weekend":
      return 2;
    case "week":
      return 7;
    case "twoweeks":
      return 14;
    case "month":
      return 30;
    default:
      return 7;
  }
}

// Call DashScope Qwen API with improved error handling
async function callDashScope(prompt: string) {
  if (!DASHSCOPE_API_KEY) {
    throw new Error("DASHSCOPE_API_KEY is not configured");
  }

  console.log("Calling DashScope API with prompt:", prompt.substring(0, 200) + "...");
  
  try {
    const endpoint = `${BASE_URL}/api/${API_VERSION}/services/aigc/text-generation/generation`;
    
    const response = await fetch(endpoint, {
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
            {
              role: "system",
              content: "Ты профессиональный планировщик путешествий. Отвечай ТОЛЬКО в валидном JSON формате, без дополнительного текста."
            },
            {
              role: "user", 
              content: prompt
            }
          ]
        },
        parameters: {
          max_tokens: 4000,
          temperature: 0.3,
          top_p: 0.8,
          result_format: "message",
          enable_search: true,
          incremental_output: false
        }
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      console.error("DashScope API error:", error);
      
      try {
        const errorData = JSON.parse(error);
        throw new Error(`DashScope API error: ${errorData.code} - ${errorData.message}`);
      } catch {
        throw new Error(`DashScope API returned ${response.status}: ${error}`);
      }
    }

    const data = await response.json();
    console.log("DashScope response received");
    
    if (!data.output?.choices?.[0]?.message?.content) {
      throw new Error("Invalid response format from DashScope API");
    }
    
    const content = data.output.choices[0].message.content;
    
    // Try to parse JSON response
    try {
      const jsonResponse = JSON.parse(content);
      return {
        success: true,
        content: jsonResponse,
        model: MODEL,
      };
    } catch (parseError) {
      console.error("Failed to parse JSON response:", parseError);
      return {
        success: true,
        content: content, // Return raw content if JSON parsing fails
        model: MODEL,
      };
    }
  } catch (error) {
    console.error("Error calling DashScope API:", error);
    throw error;
  }
}
