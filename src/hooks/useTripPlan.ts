
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api";
import { Json } from "@/integrations/supabase/types";
import { useLanguage } from "@/i18n";

export interface MultilanguageContent {
  name: string;
  address: string;
  description?: string;
  place_details?: any;
}

export interface MultilanguageData {
  en?: MultilanguageContent;
  es?: MultilanguageContent;
  ru?: MultilanguageContent;
  [key: string]: MultilanguageContent | undefined;
}

export interface Place {
  id: string;
  name: string;
  address: string;
  photos: string[];
  description?: string;
  latitude: number;
  longitude: number;
  rating?: number;
  phone?: string;
  website?: string;
  types?: string[];
  multilingual?: MultilanguageData;
}

export interface TripPlanPlace {
  id: string;
  day_number: number;
  order_number: number;
  place: Place;
}

export interface TripPlan {
  id: string;
  name: string;
  description?: string;
  places: TripPlanPlace[];
  multilingual?: MultilanguageData;
  photos?: string[];
  cover_photo?: string;
  access?: string;
  expires_at?: string;
  user_id?: string;
  generation_status?: "pending" | "streaming" | "done" | "failed";
  total_days_planned?: number | null;
  days_generated?: number | null;
  generation_error?: string | null;
}

export const useTripPlan = (tripPlanId: string) => {
  const { language } = useLanguage();

  return useQuery({
    queryKey: ['tripPlan', tripPlanId, language],
    queryFn: async (): Promise<TripPlan> => {
      const response = await api.tripPlans.getFullTripPlan(tripPlanId, language);
      if (!response.success) {
        throw new Error(response.error || 'Failed to fetch trip plan');
      }
      return response.data;
    },
    // Poll while plan is still streaming
    refetchInterval: (query) => {
      const data = query.state.data as TripPlan | undefined;
      if (!data) return false;
      if (data.generation_status === "streaming" || data.generation_status === "pending") {
        return 3000; // 3 seconds
      }
      return false;
    },
    refetchOnWindowFocus: false,
  });
};
