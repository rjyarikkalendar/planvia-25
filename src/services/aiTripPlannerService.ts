
import { supabase } from "@/integrations/supabase/client";

export interface TripFilters {
  destinations?: string[];
  activities?: string[];
  duration?: string[];
  budget?: string[];
}

export interface TripPlanResponse {
  success: boolean;
  content?: any;
  model?: string;
  error?: string;
  tripPlanId?: string;
  placeIds?: string[];
}

export interface TripPlanPlace {
  google_place_id?: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  phone?: string;
  website?: string;
  rating?: number;
  types: string[];
  photos?: string[];
  description: string;
  place_details?: any;
  multilingual: {
    ru: {
      title: string;
      description: string;
    };
    en: {
      title: string;
      description: string;
    };
    es: {
      title: string;
      description: string;
    };
  };
}

export interface TripPlanDay {
  day: number;
  places: TripPlanPlace[];
}

export interface TripPlanData {
  image: string[];
  type: "plan";
  multilingual: {
    ru: {
      title: string;
      description: string;
    };
    en: {
      title: string;
      description: string;
    };
    es: {
      title: string;
      description: string;
    };
  };
  data: TripPlanDay[];
}

// Helper function to format destinations for the prompt
const formatDestinationsForPrompt = (destinations: string[]): string => {
  if (!destinations || destinations.length === 0) {
    return "любое интересное место";
  }
  
  return destinations.map(dest => {
    // Check if it's a city,country format
    if (dest.includes(',')) {
      const [city, country] = dest.split(',').map(s => s.trim());
      return `${city} (${country})`;
    }
    return dest;
  }).join(", ");
};

export const aiTripPlannerService = {
  generateTripPlan: async (
    filters: TripFilters,
    aiModel: 'openai' | 'dashscope' = 'openai'
  ): Promise<TripPlanResponse> => {
    try {
      console.log("Calling AI Trip Planner with filters:", filters);
      
      // Format destinations properly for the prompt
      const formattedFilters = {
        ...filters,
        destinations: filters.destinations ? formatDestinationsForPrompt(filters.destinations) : undefined
      };
      
      const { data, error } = await supabase.functions.invoke("ai-trip-planner", {
        body: { filters: formattedFilters, aiModel }
      });

      if (error) {
        console.error("Edge function error:", error);
        throw new Error(error.message || 'Failed to generate trip plan');
      }

      const response = data as TripPlanResponse;

      // Fire enrichment in background (don't await)
      if (response.success && response.placeIds && response.placeIds.length > 0) {
        console.log(`Starting background enrichment for ${response.placeIds.length} places`);
        supabase.functions.invoke("enrich-places", {
          body: { placeIds: response.placeIds }
        }).then(({ data: enrichData, error: enrichError }) => {
          if (enrichError) {
            console.warn("Enrichment failed:", enrichError);
          } else {
            console.log("Enrichment complete:", enrichData);
          }
        }).catch((err) => {
          console.warn("Enrichment error:", err);
        });
      }

      return response;
    } catch (error) {
      console.error("Error generating trip plan:", error);
      return {
        success: false,
        error: error.message || 'An unexpected error occurred'
      };
    }
  },

  // Helper function to validate if response is structured trip plan
  isStructuredTripPlan: (content: any): content is TripPlanData => {
    return (
      content &&
      typeof content === 'object' &&
      content.type === 'plan' &&
      content.data &&
      Array.isArray(content.data) &&
      content.multilingual
    );
  }
};
