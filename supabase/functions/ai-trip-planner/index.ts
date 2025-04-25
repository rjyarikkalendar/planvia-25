
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import "https://deno.land/x/xhr@0.1.0/mod.ts";

// API keys from environment variables
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
const DASHSCOPE_API_KEY = Deno.env.get("DASHSCOPE_API_KEY");

// CORS headers
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// DashScope Qwen model options
const qwenModelOptions = {
  model: "qwen2.5-max-plus",
  endpoint: "https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation",
};

// OpenAI model options
const openaiModelOptions = {
  model: "gpt-4o",
  endpoint: "https://api.openai.com/v1/chat/completions",
};

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { filters, aiModel = "dashscope" } = await req.json();
    
    console.log(`Using AI model: ${aiModel}`);
    console.log("Trip filters:", filters);

    // Format the prompt based on the filters
    const prompt = formatTripPlanningPrompt(filters);
    
    // Choose model based on request
    let response;
    if (aiModel === "openai") {
      response = await callOpenAI(prompt);
    } else {
      response = await callDashScope(prompt);
    }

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

// Call DashScope Qwen API
async function callDashScope(prompt: string) {
  if (!DASHSCOPE_API_KEY) {
    throw new Error("DASHSCOPE_API_KEY is not configured");
  }

  console.log("Calling DashScope API with prompt:", prompt.substring(0, 100) + "...");
  
  try {
    const response = await fetch(qwenModelOptions.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${DASHSCOPE_API_KEY}`,
      },
      body: JSON.stringify({
        model: qwenModelOptions.model,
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
        }
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      console.error("DashScope API error:", error);
      throw new Error(`DashScope API returned ${response.status}: ${error}`);
    }

    const data = await response.json();
    console.log("DashScope response received");
    
    return {
      success: true,
      content: data.output.choices[0].message.content,
      model: "qwen2.5-max-plus",
    };
  } catch (error) {
    console.error("Error calling DashScope API:", error);
    throw error;
  }
}

// Call OpenAI API
async function callOpenAI(prompt: string) {
  if (!OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is not configured");
  }

  console.log("Calling OpenAI API with prompt:", prompt.substring(0, 100) + "...");
  
  try {
    const response = await fetch(openaiModelOptions.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: openaiModelOptions.model,
        messages: [
          {
            role: "system",
            content: "You are a professional travel planner who creates detailed and personalized travel itineraries."
          },
          {
            role: "user", 
            content: prompt
          }
        ],
        temperature: 0.7,
        max_tokens: 4000,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      console.error("OpenAI API error:", error);
      throw new Error(`OpenAI API returned ${response.status}: ${error}`);
    }

    const data = await response.json();
    console.log("OpenAI response received");
    
    return {
      success: true,
      content: data.choices[0].message.content,
      model: "gpt-4o",
    };
  } catch (error) {
    console.error("Error calling OpenAI API:", error);
    throw error;
  }
}
