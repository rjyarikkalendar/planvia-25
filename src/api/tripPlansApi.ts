
import { BaseApi } from './baseApi';
import { TripPlanCreateRequest, TripPlanUpdateRequest, ApiResponse } from './types';
import { TripPlan } from '@/hooks/useTripPlan';
import { supabase } from "@/integrations/supabase/client";

export class TripPlansApi extends BaseApi {
  constructor() {
    super('trip_plans');
  }

  // Получение плана поездки с местами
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
            types
          )
        `)
        .eq('trip_plan_id', tripPlanId)
        .order('day_number')
        .order('order_number');

      if (placesError) throw placesError;

      // Возвращаем объединенные данные
      return {
        success: true,
        data: {
          ...tripData,
          places: placesData
        } as TripPlan
      };
    } catch (error) {
      console.error(`Error getting full trip plan with id ${tripPlanId}:`, error);
      return { 
        success: false, 
        error: error.message || `Failed to get full trip plan with id ${tripPlanId}`
      };
    }
  }

  // Переопределение методов с типами для TripPlan
  async getAll(): Promise<ApiResponse<TripPlan[]>> {
    return super.getAll<TripPlan>();
  }

  async getById(id: string): Promise<ApiResponse<TripPlan>> {
    return super.getById<TripPlan>(id);
  }

  async create(tripPlan: TripPlanCreateRequest): Promise<ApiResponse<TripPlan>> {
    return super.create<TripPlan, TripPlanCreateRequest>(tripPlan);
  }

  async update(id: string, tripPlan: TripPlanUpdateRequest): Promise<ApiResponse<TripPlan>> {
    return super.update<TripPlan, TripPlanUpdateRequest>(id, tripPlan);
  }
}

export const tripPlansApi = new TripPlansApi();
