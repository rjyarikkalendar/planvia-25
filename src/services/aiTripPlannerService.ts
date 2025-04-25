
import { supabase } from "@/integrations/supabase/client";

export interface TripFilters {
  destinations?: string[];
  activities?: string[];
  duration?: string[];
  budget?: string[];
}

export interface TripPlanResponse {
  success: boolean;
  content?: string;
  model?: string;
  error?: string;
}

export const aiTripPlannerService = {
  generateTripPlan: async (
    filters: TripFilters,
    aiModel: 'openai' | 'dashscope' = 'dashscope'
  ): Promise<TripPlanResponse> => {
    try {
      console.log("Calling AI Trip Planner with filters:", filters);
      
      const { data, error } = await supabase.functions.invoke("ai-trip-planner", {
        body: { filters, aiModel }
      });

      if (error) {
        console.error("Edge function error:", error);
        throw new Error(error.message || 'Failed to generate trip plan');
      }

      return data as TripPlanResponse;
    } catch (error) {
      console.error("Error generating trip plan:", error);
      return {
        success: false,
        error: error.message || 'An unexpected error occurred'
      };
    }
  }
};
