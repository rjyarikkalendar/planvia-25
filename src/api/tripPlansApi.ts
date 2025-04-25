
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
      // Format URL with parameters
      const searchParams = new URLSearchParams();
      if (params.page) searchParams.append('page', params.page.toString());
      if (params.limit) searchParams.append('limit', params.limit.toString());
      if (params.orderBy) searchParams.append('orderBy', params.orderBy);
      if (params.orderDirection) searchParams.append('orderDirection', params.orderDirection);
      if (params.search) searchParams.append('search', params.search);

      console.log("Fetching trip plans from Supabase directly");
      
      // Instead of calling the edge function, let's query Supabase directly
      let query = supabase.from('trip_plans').select('*', { count: 'exact' });
      
      // Apply ordering if specified
      if (params.orderBy) {
        const direction = params.orderDirection || 'asc';
        query = query.order(params.orderBy, { ascending: direction === 'asc' });
      }

      // Apply pagination
      const page = params.page || 1;
      const limit = params.limit || 10;
      const start = (page - 1) * limit;
      const end = start + limit - 1;
      query = query.range(start, end);

      // Execute the query
      const { data: tripPlansData, error, count } = await query;
      
      if (error) throw error;

      // Now get the places for each trip plan
      const tripPlans = await Promise.all(
        (tripPlansData || []).map(async (tripPlan) => {
          const { data: placesData } = await supabase
            .from('trip_plan_places')
            .select(`
              id,
              day_number,
              order_number,
              place:places (
                id,
                name,
                address,
                photos,
                description,
                latitude,
                longitude,
                rating,
                phone,
                website,
                types,
                multilingual
              )
            `)
            .eq('trip_plan_id', tripPlan.id)
            .order('day_number')
            .order('order_number');

          // Convert Json to MultilanguageData for type safety
          const convertJsonToMultilanguageData = (json: Json | null): MultilanguageData | undefined => {
            if (!json) return undefined;
            return json as unknown as MultilanguageData;
          };

          return {
            ...tripPlan,
            multilingual: convertJsonToMultilanguageData(tripPlan.multilingual),
            places: (placesData || []).map((placeItem: any) => ({
              ...placeItem,
              place: {
                ...placeItem.place,
                multilingual: convertJsonToMultilanguageData(placeItem.place?.multilingual)
              }
            }))
          };
        })
      );

      // Calculate pagination information
      const totalItems = count || tripPlans.length;
      const totalPages = Math.ceil(totalItems / limit);

      return {
        success: true,
        data: {
          data: tripPlans,
          pagination: {
            currentPage: page,
            totalPages,
            totalItems,
            itemsPerPage: limit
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

  async getFullTripPlan(tripPlanId: string): Promise<ApiResponse<TripPlan>> {
    try {
      // Получаем информацию о плане
      const { data: tripData, error: tripError } = await supabase
        .from('trip_plans')
        .select('*')
        .eq('id', tripPlanId)
        .single();

      if (tripError) throw tripError;
      
      // Получаем места из плана
      const { data: placesData, error: placesError } = await supabase
        .from('trip_plan_places')
        .select(`
          id,
          day_number,
          order_number,
          place:places (
            id,
            name,
            address,
            photos,
            description,
            latitude,
            longitude,
            rating,
            phone,
            website,
            types,
            multilingual
          )
        `)
        .eq('trip_plan_id', tripPlanId)
        .order('day_number')
        .order('order_number');

      if (placesError) throw placesError;

      // Convert Json to MultilanguageData for type safety
      const convertJsonToMultilanguageData = (json: Json | null): MultilanguageData | undefined => {
        if (!json) return undefined;
        return json as unknown as MultilanguageData;
      };

      // Process and convert the trip data
      const processedTripData: TripPlan = {
        ...tripData,
        multilingual: convertJsonToMultilanguageData(tripData.multilingual),
        places: placesData.map((placeItem: any) => ({
          ...placeItem,
          place: {
            ...placeItem.place,
            multilingual: convertJsonToMultilanguageData(placeItem.place?.multilingual)
          }
        }))
      };

      // Возвращаем объединенные данные
      return {
        success: true,
        data: processedTripData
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
