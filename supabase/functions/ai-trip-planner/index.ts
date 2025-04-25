import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

// API keys from environment variables
const DASHSCOPE_API_KEY = Deno.env.get("DASHSCOPE_API_KEY");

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
    const response = await callDashScope(prompt);

    return new Response(JSON.stringify(response), {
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

// Format the trip planning prompt based on filters
function formatTripPlanningPrompt(filters: any) {
  const destinations = filters.destinations?.join(", ") || "any";
  const activities = filters.activities?.join(", ") || "any";
  const duration = filters.duration?.join(", ") || "any";
  const budget = filters.budget?.join(", ") || "any";

  return `
Create a detailed travel plan with the following preferences:
- Destinations: ${destinations}
- Activities: ${activities}
- Trip duration: ${duration}
- Budget level: ${budget}

Please provide a comprehensive travel plan including:
1. An introduction with a brief overview of the trip
2. Day-by-day itinerary with activities, attractions, and estimated times
3. Recommended accommodations
4. Transportation recommendations between locations
5. Estimated budget breakdown
6. Practical tips for the destination(s)
7. Must-try local foods and drinks

Format the response in a well-structured, easy-to-read format with clear sections and headings.
`;
}

// Call DashScope Qwen API with improved error handling based on official docs
async function callDashScope(prompt: string) {
  if (!DASHSCOPE_API_KEY) {
    throw new Error("DASHSCOPE_API_KEY is not configured");
  }

  console.log("Calling DashScope API with prompt:", prompt.substring(0, 100) + "...");
  
  try {
    const endpoint = `${BASE_URL}/api/${API_VERSION}/services/aigc/text-generation/generation`;
    
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${DASHSCOPE_API_KEY}`,
        "X-DashScope-Client": "web", // Added as per docs
      },
      body: JSON.stringify({
        model: MODEL,
        input: {
          messages: [
            {
              role: "system",
              content: "You are a professional travel planner who creates detailed and personalized travel itineraries."
            },
            {
              role: "user", 
              content: prompt
            }
          ]
        },
        parameters: {
          max_tokens: 4000,
          temperature: 0.7,
          top_p: 0.8,
          result_format: "message", // Added as per docs
          enable_search: true, // Added as per docs for better context
          incremental_output: false // We want complete responses
        }
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      console.error("DashScope API error:", error);
      
      // Parse error response according to docs
      try {
        const errorData = JSON.parse(error);
        throw new Error(`DashScope API error: ${errorData.code} - ${errorData.message}`);
      } catch {
        throw new Error(`DashScope API returned ${response.status}: ${error}`);
      }
    }

    const data = await response.json();
    console.log("DashScope response received");
    
    // Validate response format according to docs
    if (!data.output?.choices?.[0]?.message?.content) {
      throw new Error("Invalid response format from DashScope API");
    }
    
    return {
      success: true,
      content: data.output.choices[0].message.content,
      model: MODEL,
    };
  } catch (error) {
    console.error("Error calling DashScope API:", error);
    throw error;
  }
}
