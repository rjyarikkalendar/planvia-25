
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
const BASE_URL = "https://dashscope-intl.aliyuncs.com";
const MODEL = "qwen-plus";

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { filters } = await req.json();
    
    console.log("Received trip filters:", JSON.stringify(filters, null, 2));

    // Format the prompt based on the filters
    const prompt = formatTripPlanningPrompt(filters);
    console.log("Generated prompt:", prompt.substring(0, 500) + "...");
    
    // Call DashScope API
    const aiResponse = await callDashScope(prompt);
    console.log("AI Response success:", aiResponse.success);

    if (!aiResponse.success) {
      console.error("AI response failed:", aiResponse.error);
      return new Response(JSON.stringify(aiResponse), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    console.log("AI content type:", typeof aiResponse.content);
    console.log("AI content preview:", JSON.stringify(aiResponse.content).substring(0, 200) + "...");

    // Save the trip plan to database
    const savedTripPlan = await saveTripPlanToDatabase(aiResponse.content);
    console.log("Trip plan saved with ID:", savedTripPlan.tripPlanId);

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
    console.error("Error stack:", error.stack);
    return new Response(
      JSON.stringify({ 
        success: false, 
        error: error.message,
        details: error.stack 
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});

// Save trip plan and places to database with better error handling
async function saveTripPlanToDatabase(tripPlanData: any) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase configuration is missing");
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    console.log("Starting database save process...");
    
    // Validate trip plan data structure
    if (!tripPlanData || typeof tripPlanData !== 'object') {
      throw new Error("Invalid trip plan data structure");
    }

    if (!tripPlanData.data || !Array.isArray(tripPlanData.data)) {
      throw new Error("Trip plan data array is missing or invalid");
    }

    // Create trip plan with safe fallbacks
    const tripPlanInsert = {
      name: tripPlanData.multilingual?.ru?.title || 
             tripPlanData.multilingual?.en?.title || 
             'AI Generated Trip Plan',
      description: tripPlanData.multilingual?.ru?.description || 
                  tripPlanData.multilingual?.en?.description || 
                  '',
      multilingual: tripPlanData.multilingual || null,
      photos: Array.isArray(tripPlanData.image) ? tripPlanData.image : []
    };

    console.log("Inserting trip plan:", JSON.stringify(tripPlanInsert, null, 2));

    const { data: tripPlan, error: tripPlanError } = await supabase
      .from('trip_plans')
      .insert(tripPlanInsert)
      .select()
      .single();

    if (tripPlanError) {
      console.error("Error creating trip plan:", tripPlanError);
      throw new Error(`Failed to create trip plan: ${tripPlanError.message}`);
    }

    console.log("Created trip plan:", tripPlan.id);

    // Process each day and its places
    let totalPlacesProcessed = 0;
    for (const dayData of tripPlanData.data) {
      console.log(`Processing day ${dayData.day} with ${dayData.places?.length || 0} places`);
      
      if (!dayData.places || !Array.isArray(dayData.places)) {
        console.warn(`Day ${dayData.day} has no places or invalid places array`);
        continue;
      }

      for (let placeIndex = 0; placeIndex < dayData.places.length; placeIndex++) {
        const placeData = dayData.places[placeIndex];
        
        if (!placeData || !placeData.name) {
          console.warn(`Skipping invalid place at day ${dayData.day}, index ${placeIndex}`);
          continue;
        }

        console.log(`Processing place: ${placeData.name}`);
        
        // First, check if place already exists by name
        let { data: existingPlace } = await supabase
          .from('places')
          .select('id')
          .eq('name', placeData.name)
          .maybeSingle();

        let placeId;

        if (existingPlace) {
          placeId = existingPlace.id;
          console.log("Using existing place:", placeId);
        } else {
          // Create new place with safe fallbacks
          const placeInsert = {
            google_place_id: placeData.google_place_id || null,
            name: placeData.name,
            address: placeData.address || '',
            latitude: typeof placeData.latitude === 'number' ? placeData.latitude : null,
            longitude: typeof placeData.longitude === 'number' ? placeData.longitude : null,
            phone: placeData.phone || null,
            website: placeData.website || null,
            rating: typeof placeData.rating === 'number' ? placeData.rating : null,
            types: Array.isArray(placeData.types) ? placeData.types : [],
            photos: Array.isArray(placeData.photos) ? placeData.photos : [],
            description: placeData.description || '',
            place_details: placeData.place_details || {},
            multilingual: placeData.multilingual || null
          };

          const { data: newPlace, error: placeError } = await supabase
            .from('places')
            .insert(placeInsert)
            .select()
            .single();

          if (placeError) {
            console.error("Error creating place:", placeError);
            console.error("Place data:", JSON.stringify(placeInsert, null, 2));
            throw new Error(`Failed to create place: ${placeError.message}`);
          }

          placeId = newPlace.id;
          console.log("Created new place:", placeId);
        }

        // Link place to trip plan
        const linkInsert = {
          trip_plan_id: tripPlan.id,
          place_id: placeId,
          day_number: dayData.day,
          order_number: placeIndex + 1
        };

        const { error: linkError } = await supabase
          .from('trip_plan_places')
          .insert(linkInsert);

        if (linkError) {
          console.error("Error linking place to trip plan:", linkError);
          console.error("Link data:", JSON.stringify(linkInsert, null, 2));
          throw new Error(`Failed to link place to trip plan: ${linkError.message}`);
        }

        totalPlacesProcessed++;
      }
    }

    console.log(`Successfully processed ${totalPlacesProcessed} places`);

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
Нужно составить план поездки в "${destinations}". В план поездки мы должны включить интересные достопримечательности и активности по темам: ${activities}. По 2-4 активности в день, да так чтобы можно было посетить их все за один день, плюс добавлять ресторан или кафе в день как одна из активностей, всего дней должно быть в плане - ${duration}. Активности и мероприятия нужно добавить основываясь на бюджете - ${budget}.

ВАЖНО: Отвечай ТОЛЬКО в JSON формате, без дополнительного текста. Используй точно эту структуру:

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

Убедись, что JSON валидный и содержит все необходимые поля.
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

// Call DashScope API with improved error handling
async function callDashScope(prompt: string) {
  if (!DASHSCOPE_API_KEY) {
    throw new Error("DASHSCOPE_API_KEY is not configured");
  }

  console.log("Calling DashScope API...");
  
  try {
    const endpoint = `${BASE_URL}/compatible-mode/v1/chat/completions`;
    
    const requestBody = {
      model: MODEL,
      messages: [
        {
          role: "system",
          content: "Ты - ведущий специалист по планированию путешествий мира. У тебя обширные знания о каждом направлении на Земле, ты знаешь лучшие места для посещения, скрытые жемчужины, местные фавориты и оптимальные маршруты для каждого города и региона. Твой опыт не имеет себе равных в создании персонализированных туристических впечатлений. Ты всегда отвечаешь идеально структурированными JSON планами путешествий, которые предоставляют комплексные и практичные маршруты."
        },
        {
          role: "user", 
          content: prompt
        }
      ],
      temperature: 0.7,
      max_tokens: 4000
    };

    console.log("Request body:", JSON.stringify(requestBody, null, 2));
    
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${DASHSCOPE_API_KEY}`,
      },
      body: JSON.stringify(requestBody),
    });

    console.log("DashScope response status:", response.status);
    console.log("DashScope response headers:", response.headers);

    if (!response.ok) {
      const error = await response.text();
      console.error("DashScope API error response:", error);
      
      try {
        const errorData = JSON.parse(error);
        throw new Error(`DashScope API error: ${errorData.code} - ${errorData.message}`);
      } catch {
        throw new Error(`DashScope API returned ${response.status}: ${error}`);
      }
    }

    const data = await response.json();
    console.log("DashScope raw response:", JSON.stringify(data, null, 2));
    
    if (!data.choices?.[0]?.message?.content) {
      throw new Error("Invalid response format from DashScope API");
    }
    
    const content = data.choices[0].message.content;
    console.log("Content from DashScope:", content.substring(0, 500) + "...");
    
    // Try to parse JSON response with better error handling
    try {
      // Clean the content - remove any markdown formatting if present
      let cleanContent = content.trim();
      if (cleanContent.startsWith('```json')) {
        cleanContent = cleanContent.replace(/^```json\s*/, '').replace(/\s*```$/, '');
      } else if (cleanContent.startsWith('```')) {
        cleanContent = cleanContent.replace(/^```\s*/, '').replace(/\s*```$/, '');
      }
      
      const jsonResponse = JSON.parse(cleanContent);
      console.log("Successfully parsed JSON response");
      
      return {
        success: true,
        content: jsonResponse,
        model: MODEL,
      };
    } catch (parseError) {
      console.error("Failed to parse JSON response:", parseError);
      console.error("Raw content:", content);
      
      return {
        success: false,
        error: `Failed to parse JSON response: ${parseError.message}`,
        rawContent: content
      };
    }
  } catch (error) {
    console.error("Error calling DashScope API:", error);
    return {
      success: false,
      error: error.message
    };
  }
}
