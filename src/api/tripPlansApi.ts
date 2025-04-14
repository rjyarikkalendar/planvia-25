
import { BaseApi } from './baseApi';
import { TripPlanCreateRequest, TripPlanUpdateRequest, ApiResponse } from './types';
import { TripPlan } from '@/hooks/useTripPlan';
import { supabase } from "@/integrations/supabase/client";

export class TripPlansApi extends BaseApi<TripPlan, TripPlanCreateRequest, TripPlanUpdateRequest> {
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

  // Удаление плана поездки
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
