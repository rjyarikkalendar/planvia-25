
import { BaseApi } from './baseApi';
import { TripPlanCreateRequest, TripPlanUpdateRequest, ApiResponse } from './types';
import { TripPlan, MultilanguageData } from '@/hooks/useTripPlan';
import { supabase } from "@/integrations/supabase/client";
import { Json } from "@/integrations/supabase/types";

interface PaginationParams {
  page?: number;
  limit?: number;
  orderBy?: string;
  orderDirection?: 'asc' | 'desc';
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

  async getPopularDestinations(params: PaginationParams = {}): Promise<ApiResponse<PaginatedResponse<TripPlan>>> {
    try {
      const page = params.page || 1;
      const size = params.limit || 10;
      const lang = params.lang || 'en';

      console.log("Fetching trip plans from edge function api-web-plans");
      
      const { data, error } = await supabase.functions.invoke('api-web-plans', {
        body: { 
          page, 
          size,
          lang
        }
      });

      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Failed to fetch trip plans');

      const tripPlans = data.data || [];
      const totalItems = data.total || tripPlans.length;
      const totalPages = Math.ceil(totalItems / size);

      return {
        success: true,
        data: {
          data: tripPlans,
          pagination: {
            currentPage: page,
            totalPages,
            totalItems,
            itemsPerPage: size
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

  async getFullTripPlan(tripPlanId: string, lang?: string): Promise<ApiResponse<TripPlan>> {
    try {
      const language = lang || 'en';

      console.log(`Fetching full trip plan ${tripPlanId} from edge function api-web-plans`);
      
      const { data, error } = await supabase.functions.invoke('api-web-plans', {
        body: { 
          tripPlanId,
          lang: language
        }
      });

      if (error) throw error;
      if (!data?.success) throw new Error(data?.error || 'Failed to fetch trip plan');

      return {
        success: true,
        data: data.data
      };
    } catch (error) {
      console.error(`Error getting full trip plan with id ${tripPlanId}:`, error);
      return { 
        success: false, 
        error: error.message || `Failed to get full trip plan with id ${tripPlanId}`
      };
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
