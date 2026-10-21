
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api";
import { Json } from "@/integrations/supabase/types";
import { useLanguage } from "@/i18n";
import { useEffect } from 'react';
import { observeTripCreation } from '@/lib/funnelAnalytics';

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
  session_fingerprint?: string | null;
  location?: { city?: string; country?: string; type?: string } | null;
}


export const useTripPlan = (tripPlanId: string) => {
  const { language } = useLanguage();

  const query = useQuery({
    queryKey: ['tripPlan', tripPlanId, language],
    queryFn: async (): Promise<TripPlan> => {
      const offlineKey = `planvia-offline:${tripPlanId}:${language}`;
      try {
        const response = await api.tripPlans.getFullTripPlan(tripPlanId, language);
        if (!response.success) {
          throw new Error(response.error || 'Failed to fetch trip plan');
        }
        // Refresh the saved offline copy (Plus feature) whenever online
        if (localStorage.getItem(offlineKey)) {
          try { localStorage.setItem(offlineKey, JSON.stringify(response.data)); } catch { /* quota */ }
        }
        return response.data;
      } catch (e) {
        const cached = localStorage.getItem(offlineKey);
        if (cached) return JSON.parse(cached) as TripPlan;
        throw e;
      }
    },
    // Always treat as fresh when polling — bypasses global staleTime.
    staleTime: 0,
    // Poll while plan is still streaming, and continue briefly after `done`
    // to catch late-arriving translations/photos that may land just after
    // the status flips.
    // Poll only while the plan is still being generated. Once status is
    // done/failed, stop polling — realtime channels in Index.tsx invalidate
    // the query when late updates (photos, translations) arrive.
    refetchInterval: (query) => {
      const data = query.state.data as TripPlan | undefined;
      if (!data) return 3000;
      if (data.generation_status === "streaming" || data.generation_status === "pending") {
        return 3000;
      }
      return false;
    },
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (query.data) observeTripCreation(query.data.id, query.data.generation_status);
  }, [query.data?.id, query.data?.generation_status]);
  return query;
};
