
import { supabase } from "@/integrations/supabase/client";
import { getBrowserFingerprint } from "@/lib/fingerprint";

export type LocationType = 'continent' | 'country' | 'region' | 'city';

export interface TripLocation {
  type?: LocationType;
  city?: string;
  country?: string;
  continent?: string;
}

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
  limit?: { allowed: boolean; reason?: string; used: number; limit: number; tier: string };
}

export interface TripPlanPlace {
  name: string;
  types: string[];
  description: string;
}

export interface TripPlanDay {
  day: number;
  places: TripPlanPlace[];
}

export interface TripPlanData {
  type: "plan";
  title: string;
  description: string;
  data: TripPlanDay[];
}

// Helper function to format destinations for the prompt
const formatDestinationsForPrompt = (destinations: string[]): string => {
  if (!destinations || destinations.length === 0) {
    return "any interesting place";
  }
  
  return destinations.map(dest => {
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
    aiModel: 'openai' | 'dashscope' = 'openai',
    language: string = 'en',
    location?: TripLocation
  ): Promise<TripPlanResponse> => {
    try {
      console.log("Calling AI Trip Planner with filters:", filters, "language:", language);
      
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      const userId = user?.id || null;
      
      // Format destinations properly for the prompt
      const formattedFilters = {
        ...filters,
        destinations: filters.destinations ? formatDestinationsForPrompt(filters.destinations) : undefined
      };
      
      // Derive location_type: city → region (if nature activity), else as-is
      const hasNature = (filters.activities || []).some(a => a.toLowerCase() === 'nature');
      const baseType = location?.type || (location?.city ? 'city' : location?.country ? 'country' : location?.continent ? 'continent' : undefined);
      const effectiveType: LocationType | undefined = baseType === 'city' && hasNature ? 'region' : baseType;
      const radiusKm = effectiveType === 'continent' ? 30 : effectiveType === 'country' ? 30 : 30; // 30km between same-day places for ALL types

      const enrichedLocation: TripLocation | undefined = location
        ? { ...location, type: effectiveType }
        : undefined;

      const fingerprint = await getBrowserFingerprint().catch(() => null);

      const { data, error } = await supabase.functions.invoke("ai-trip-planner", {
        body: {
          filters: formattedFilters,
          aiModel,
          language,
          userId,
          location: enrichedLocation,
          locationType: effectiveType,
          locationRadiusKm: radiusKm,
          fingerprint,
        }
      });

      if (error) {
        // supabase.functions.invoke wraps non-2xx in error with context (Response)
        const ctx: any = (error as any)?.context;
        if (ctx && typeof ctx.json === "function") {
          try {
            const body = await ctx.clone().json();
            if (body?.error === "plan_limit_reached" && body?.limit) {
              return { success: false, error: "plan_limit_reached", limit: body.limit };
            }
            if (body?.error) return { success: false, error: String(body.error) };
          } catch { /* ignore */ }
        }
        console.error("Edge function error:", error);
        throw new Error(error.message || 'Failed to generate trip plan');
      }

      const response = data as TripPlanResponse;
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
      Array.isArray(content.data)
    );
  }
};
