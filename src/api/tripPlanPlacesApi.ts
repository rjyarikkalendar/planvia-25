
import { BaseApi } from './baseApi';
import { TripPlanPlaceCreateRequest, TripPlanPlaceUpdateRequest, ApiResponse } from './types';
import { TripPlanPlace } from '@/hooks/useTripPlan';
import { supabase } from "@/integrations/supabase/client";

export class TripPlanPlacesApi extends BaseApi {
  constructor() {
    super('trip_plan_places');
  }

  // Получение мест для конкретного плана поездки
  async getByTripPlanId(tripPlanId: string): Promise<ApiResponse<TripPlanPlace[]>> {
    try {
      const { data, error } = await supabase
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
            types
          )
        `)
        .eq('trip_plan_id', tripPlanId)
        .order('day_number')
        .order('order_number');

      if (error) throw error;
      return { success: true, data: data as TripPlanPlace[] };
    } catch (error) {
      console.error(`Error getting places for trip plan with id ${tripPlanId}:`, error);
      return { 
        success: false, 
        error: error.message || `Failed to get places for trip plan with id ${tripPlanId}`
      };
    }
  }

  // Переопределение методов с типами для TripPlanPlace
  async getAll(): Promise<ApiResponse<TripPlanPlace[]>> {
    return super.getAll<TripPlanPlace>();
  }

  async getById(id: string): Promise<ApiResponse<TripPlanPlace>> {
    return super.getById<TripPlanPlace>(id);
  }

  async create(tripPlanPlace: TripPlanPlaceCreateRequest): Promise<ApiResponse<TripPlanPlace>> {
    return super.create<TripPlanPlace, TripPlanPlaceCreateRequest>(tripPlanPlace);
  }

  async update(id: string, tripPlanPlace: TripPlanPlaceUpdateRequest): Promise<ApiResponse<TripPlanPlace>> {
    return super.update<TripPlanPlace, TripPlanPlaceUpdateRequest>(id, tripPlanPlace);
  }
}

export const tripPlanPlacesApi = new TripPlanPlacesApi();
