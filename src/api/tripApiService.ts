
import { supabase } from "@/integrations/supabase/client";
import { TripPlan, TripPlanPlace, Place } from "@/hooks/useTripPlan";

// Типизация ответов с сервера
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

// API для работы с планами поездок
export const tripApiService = {
  // Операции с планами поездок
  async createTripPlan(name: string, description?: string): Promise<TripPlan> {
    const { data, error } = await supabase.functions.invoke<ApiResponse<TripPlan>>('trip-crud', {
      body: { action: 'createTripPlan', name, description }
    });

    if (error) throw new Error(`Ошибка API: ${error.message}`);
    if (!data?.success) throw new Error(data?.error || 'Неизвестная ошибка');
    
    return data.data as TripPlan;
  },

  async updateTripPlan(tripPlanId: string, updates: { name?: string; description?: string }): Promise<TripPlan> {
    const { data, error } = await supabase.functions.invoke<ApiResponse<TripPlan>>('trip-crud', {
      body: { action: 'updateTripPlan', tripPlanId, ...updates }
    });

    if (error) throw new Error(`Ошибка API: ${error.message}`);
    if (!data?.success) throw new Error(data?.error || 'Неизвестная ошибка');
    
    return data.data as TripPlan;
  },

  async deleteTripPlan(tripPlanId: string): Promise<void> {
    const { data, error } = await supabase.functions.invoke<ApiResponse<void>>('trip-crud', {
      body: { action: 'deleteTripPlan', tripPlanId }
    });

    if (error) throw new Error(`Ошибка API: ${error.message}`);
    if (!data?.success) throw new Error(data?.error || 'Неизвестная ошибка');
  },

  async getTripPlan(tripPlanId: string): Promise<TripPlan> {
    const { data, error } = await supabase.functions.invoke<ApiResponse<TripPlan>>('trip-crud', {
      body: { action: 'getTripPlan', tripPlanId }
    });

    if (error) throw new Error(`Ошибка API: ${error.message}`);
    if (!data?.success) throw new Error(data?.error || 'Неизвестная ошибка');
    
    return data.data as TripPlan;
  },

  async getAllTripPlans(): Promise<TripPlan[]> {
    const { data, error } = await supabase.functions.invoke<ApiResponse<TripPlan[]>>('trip-crud', {
      body: { action: 'getAllTripPlans' }
    });

    if (error) throw new Error(`Ошибка API: ${error.message}`);
    if (!data?.success) throw new Error(data?.error || 'Неизвестная ошибка');
    
    return data.data as TripPlan[];
  },

  // Операции с местами в плане
  async addPlaceToTrip(
    tripPlanId: string, 
    placeId: string, 
    dayNumber: number, 
    orderNumber: number
  ): Promise<TripPlanPlace> {
    const { data, error } = await supabase.functions.invoke<ApiResponse<TripPlanPlace>>('trip-crud', {
      body: { 
        action: 'addPlaceToTrip', 
        tripPlanId, 
        placeId, 
        dayNumber, 
        orderNumber 
      }
    });

    if (error) throw new Error(`Ошибка API: ${error.message}`);
    if (!data?.success) throw new Error(data?.error || 'Неизвестная ошибка');
    
    return data.data as TripPlanPlace;
  },

  async updateTripPlace(
    tripPlaceId: string, 
    updates: { dayNumber?: number; orderNumber?: number }
  ): Promise<TripPlanPlace> {
    const { data, error } = await supabase.functions.invoke<ApiResponse<TripPlanPlace>>('trip-crud', {
      body: { 
        action: 'updateTripPlace', 
        tripPlaceId,
        dayNumber: updates.dayNumber,
        orderNumber: updates.orderNumber
      }
    });

    if (error) throw new Error(`Ошибка API: ${error.message}`);
    if (!data?.success) throw new Error(data?.error || 'Неизвестная ошибка');
    
    return data.data as TripPlanPlace;
  },

  async deleteTripPlace(tripPlaceId: string): Promise<void> {
    const { data, error } = await supabase.functions.invoke<ApiResponse<void>>('trip-crud', {
      body: { action: 'deleteTripPlace', tripPlaceId }
    });

    if (error) throw new Error(`Ошибка API: ${error.message}`);
    if (!data?.success) throw new Error(data?.error || 'Неизвестная ошибка');
  },

  async getTripPlaces(tripPlanId: string): Promise<TripPlanPlace[]> {
    const { data, error } = await supabase.functions.invoke<ApiResponse<TripPlanPlace[]>>('trip-crud', {
      body: { action: 'getTripPlaces', tripPlanId }
    });

    if (error) throw new Error(`Ошибка API: ${error.message}`);
    if (!data?.success) throw new Error(data?.error || 'Неизвестная ошибка');
    
    return data.data as TripPlanPlace[];
  },

  // Обновление полного плана поездки с местами через один вызов
  async getFullTripPlan(tripPlanId: string): Promise<TripPlan> {
    // Получаем информацию о плане
    const { data: tripData, error: tripError } = await supabase.functions.invoke<ApiResponse<TripPlan>>('trip-crud', {
      body: { action: 'getTripPlan', tripPlanId }
    });

    if (tripError) throw new Error(`Ошибка API: ${tripError.message}`);
    if (!tripData?.success) throw new Error(tripData?.error || 'Неизвестная ошибка получения плана');
    
    // Получаем места из плана
    const { data: placesData, error: placesError } = await supabase.functions.invoke<ApiResponse<TripPlanPlace[]>>('trip-crud', {
      body: { action: 'getTripPlaces', tripPlanId }
    });

    if (placesError) throw new Error(`Ошибка API: ${placesError.message}`);
    if (!placesData?.success) throw new Error(placesData?.error || 'Неизвестная ошибка получения мест');

    // Возвращаем объединенные данные
    return {
      ...(tripData.data as TripPlan),
      places: placesData.data as TripPlanPlace[]
    };
  }
};
