
import { BaseApi } from './baseApi';
import { TripPlanCreateRequest, TripPlanUpdateRequest, ApiResponse } from './types';
import { TripPlan, MultilanguageData } from '@/hooks/useTripPlan';
import { supabase } from "@/integrations/supabase/client";
import { Json } from "@/integrations/supabase/types";

interface PaginationParams {
  page?: number;
  limit?: number;
  search?: string;
  lang?: string;
}

interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalItems: number;
    itemsPerPage: number;
  };
}

export class TripPlansApi extends BaseApi<TripPlan, TripPlanCreateRequest, TripPlanUpdateRequest> {
  constructor() {
    super('trip_plans');
  }

  async listPlansCatalog(params: {
    page?: number;
    size?: number;
    lang?: string;
    q?: string;
    region?: string;
    minDays?: number | null;
    maxDays?: number | null;
    types?: string[];
    sort?: 'newest' | 'duration_asc' | 'duration_desc' | 'alpha' | 'popular';
  } = {}): Promise<ApiResponse<{
    items: Array<{
      id: string;
      name: string;
      description: string | null;
      photos: string[];
      cover_photo: string | null;
      total_days_planned: number | null;
      location_region: string | null;
      views_count: number;
      place_types: string[];
    }>;
    page: number;
    size: number;
    total: number;
    totalPages: number;
  }>> {
    try {
      const qp = new URLSearchParams({
        page: String(params.page ?? 1),
        size: String(params.size ?? 12),
        lang: params.lang ?? 'en',
        sort: params.sort ?? 'newest',
      });
      if (params.q) qp.set('q', params.q);
      if (params.region) qp.set('region', params.region);
      if (params.minDays != null) qp.set('min_days', String(params.minDays));
      if (params.maxDays != null) qp.set('max_days', String(params.maxDays));
      if (params.types && params.types.length) qp.set('types', params.types.join(','));

      const url = `https://nuhiqahpbaqblcraazwn.supabase.co/functions/v1/api-plans?${qp.toString()}`;
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA',
          'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA',
          'Accept': 'application/json',
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return { success: true, data };
    } catch (e: any) {
      return { success: false, error: e.message || 'Failed to load catalog' };
    }
  }

  async getPopularDestinations(params: PaginationParams = {}): Promise<ApiResponse<PaginatedResponse<TripPlan>>> {
    try {
      const page = params.page || 1;
      const size = params.limit || 10;
      const lang = params.lang || 'en';

      console.log(`Fetching trip plans via api-web-plans: page=${page}, size=${size}, lang=${lang}`);
      
      // Build query parameters
      const queryParams = new URLSearchParams({
        page: page.toString(),
        size: size.toString(),
        lang: lang
      });
      
      if (params.search) {
        queryParams.append('q', params.search);
      }

      // Use direct fetch to edge function with GET method and query parameters
      const url = `https://nuhiqahpbaqblcraazwn.supabase.co/functions/v1/api-web-plans?${queryParams.toString()}`;
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA',
          'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA',
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();

      // Transform response to match expected format
      const tripPlans = (data.items || []).map((item: any) => ({
        id: item.id,
        name: item.name,
        description: item.description,
        photos: item.photos || [],
        cover_photo: item.cover_photo || null,
        total_days_planned: item.total_days_planned ?? null,
        created_at: item.created_at,
        updated_at: item.updated_at,
        multilingual: item.multilingual,
        places: (item.days || []).flatMap((day: any, dayIndex: number) =>
          (day.places || []).map((place: any, placeIndex: number) => ({
            id: `${item.id}-${dayIndex}-${placeIndex}`,
            day_number: day.day,
            order_number: placeIndex + 1,
            place: {
              id: place.id,
              name: place.name,
              address: place.address,
              photos: place.photos || [],
              description: place.description,
              latitude: place.lat,
              longitude: place.lng,
              rating: place.rating,
              phone: null,
              website: null,
              types: place.types || [],
              multilingual: null
            }
          }))
        )
      }));

      return {
        success: true,
        data: {
          data: tripPlans,
          pagination: {
            currentPage: data.page,
            totalPages: data.totalPages,
            totalItems: data.total,
            itemsPerPage: data.size
          }
        }
      };
    } catch (error) {
      console.error('Error getting popular destinations:', error);
      return {
        success: false,
        error: error.message || 'Failed to get popular destinations'
      };
    }
  }

  async getFullTripPlan(tripPlanId: string, lang: string = 'en'): Promise<ApiResponse<TripPlan>> {
    try {
      console.log(`Fetching trip plan via api-web-plans: id=${tripPlanId}, lang=${lang}`);
      
      // Build query parameters for getting specific trip plan
      const queryParams = new URLSearchParams({
        id: tripPlanId,
        lang: lang
      });

      // Use direct fetch to edge function with GET method
      const url = `https://nuhiqahpbaqblcraazwn.supabase.co/functions/v1/api-web-plans?${queryParams.toString()}`;
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA',
          'apikey': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA',
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      if (!data) throw new Error('No data returned');

      // Transform response to match expected format
      const tripPlan: TripPlan = {
        id: data.id,
        name: data.name,
        description: data.description,
        multilingual: data.multilingual,
        access: data.access,
        expires_at: data.expires_at,
        user_id: data.user_id,
        generation_status: data.generation_status,
        total_days_planned: data.total_days_planned,
        days_generated: data.days_generated,
        generation_error: data.generation_error,
        photos: data.photos,
        cover_photo: data.cover_photo,
        places: (data.days || []).flatMap((day: any) =>
          (day.places || []).map((place: any, placeIndex: number) => ({
            id: place.tpp_id || `${data.id}-${day.day}-${placeIndex}`,
            day_number: day.day,
            order_number: placeIndex + 1,
            place: {
              id: place.id,
              name: place.name,
              address: place.address,
              photos: place.photos || [],
              description: place.description,
              latitude: place.lat,
              longitude: place.lng,
              rating: place.rating,
              phone: null,
              website: null,
              types: place.types || [],
              multilingual: null
            }
          }))
        )
      };

      return {
        success: true,
        data: tripPlan
      };
    } catch (error) {
      console.error(`Error getting full trip plan with id ${tripPlanId}:`, error);
      return { 
        success: false, 
        error: error.message || `Failed to get full trip plan with id ${tripPlanId}`
      };
    }
  }

  // Reorder places - sends full day structure via PUT
  async reorderPlaces(tripPlanId: string, days: Array<{ day: number; places: Array<{ place_id: string; order: number }> }>): Promise<ApiResponse<any>> {
    try {
      const anonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA';
      // Prefer the current user's session token so the server can authorize edits.
      const { data: { session } } = await supabase.auth.getSession();
      const bearer = session?.access_token || anonKey;
      // For TEMPORARY (anonymous) drafts, the server checks a session fingerprint
      // header to ensure only the creating session may edit.
      const { getBrowserFingerprint } = await import('@/lib/fingerprint');
      let fp = '';
      try { fp = await getBrowserFingerprint(); } catch { /* ignore */ }
      const url = `https://nuhiqahpbaqblcraazwn.supabase.co/functions/v1/api-web-plans?id=${tripPlanId}`;
      const response = await fetch(url, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${bearer}`,
          'apikey': anonKey,
          'Content-Type': 'application/json',
          ...(fp ? { 'x-session-fingerprint': fp } : {}),
        },
        body: JSON.stringify({ days })
      });

      if (!response.ok) {
        let msg = `HTTP ${response.status}`;
        try { const j = await response.json(); if (j?.error) msg = j.error; } catch {}
        return { success: false, error: msg };
      }

      const result = await response.json();
      return { success: true, data: result };
    } catch (error) {
      console.error('Error reordering places:', error);
      return { success: false, error: error.message || 'Failed to reorder places' };
    }
  }



  async delete(id: string): Promise<ApiResponse<null>> {
    try {
      // Сначала удаляем связанные места из плана
      const { error: placesDeleteError } = await supabase
        .from('trip_plan_places')
        .delete()
        .eq('trip_plan_id', id);

      if (placesDeleteError) throw placesDeleteError;
      
      // Затем удаляем сам план
      const { error: planDeleteError } = await supabase
        .from('trip_plans')
        .delete()
        .eq('id', id);

      if (planDeleteError) throw planDeleteError;

      return { success: true, data: null };
    } catch (error) {
      console.error(`Error deleting trip plan with id ${id}:`, error);
      return { 
        success: false, 
        error: error.message || `Failed to delete trip plan with id ${id}`
      };
    }
  }
}

export const tripPlansApi = new TripPlansApi();
