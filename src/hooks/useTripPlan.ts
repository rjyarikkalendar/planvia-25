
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
    // Always treat as fresh when polling — bypasses global staleTime.
    staleTime: 0,
    // Poll while plan is still streaming, and continue briefly after `done`
    // to catch late-arriving translations/photos that may land just after
    // the status flips.
    refetchInterval: (query) => {
      const data = query.state.data as TripPlan | undefined;
      if (!data) return 3000; // initial load — keep polling until we get something
      if (data.generation_status === "streaming" || data.generation_status === "pending") {
        return 3000;
      }
      // After done/failed: do a few more polls to catch tail updates
      // (photos, translations). We use updatedAt as a soft cutoff.
      const lastUpdated = query.state.dataUpdatedAt || 0;
      const sinceUpdate = Date.now() - lastUpdated;
      const placesWithoutPhotos = (data.places || []).filter(
        (p) => !p.place.photos || p.place.photos.length === 0,
      ).length;
      if (placesWithoutPhotos > 0 && sinceUpdate < 30_000) {
        return 4000;
      }
      return false;
    },
    refetchOnWindowFocus: false,
  });
};
