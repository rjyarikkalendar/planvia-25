
import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

// Константы для CORS
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
};

// Типы для запросов
interface CreateTripPlan {
  action: 'createTripPlan';
  name: string;
  description?: string;
}

interface UpdateTripPlan {
  action: 'updateTripPlan';
  tripPlanId: string;
  name?: string;
  description?: string;
}

interface DeleteTripPlan {
  action: 'deleteTripPlan';
  tripPlanId: string;
}

interface GetTripPlan {
  action: 'getTripPlan';
  tripPlanId: string;
}

interface GetAllTripPlans {
  action: 'getAllTripPlans';
}

interface AddPlaceToTrip {
  action: 'addPlaceToTrip';
  tripPlanId: string;
  placeId: string;
  dayNumber: number;
  orderNumber: number;
}

interface UpdateTripPlace {
  action: 'updateTripPlace';
  tripPlaceId: string;
  dayNumber?: number;
  orderNumber?: number;
}

interface DeleteTripPlace {
  action: 'deleteTripPlace';
  tripPlaceId: string;
}

interface GetTripPlaces {
  action: 'getTripPlaces';
  tripPlanId: string;
}

type RequestBody = 
  | CreateTripPlan
  | UpdateTripPlan
  | DeleteTripPlan
  | GetTripPlan
  | GetAllTripPlans
  | AddPlaceToTrip
  | UpdateTripPlace
  | DeleteTripPlace
  | GetTripPlaces;

// Функция-обработчик запросов
serve(async (req) => {
  console.log("Запрос получен:", req.method, req.url);
  
  // Обработка OPTIONS запроса (CORS preflight)
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Получаем переменные окружения для Supabase
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
      throw new Error('Отсутствуют переменные окружения для Supabase');
    }

    // Создаем клиент Supabase
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Парсим тело запроса
    const reqData: RequestBody = await req.json();
    console.log("Полученные данные:", reqData);

    // Обработка различных типов действий
    switch (reqData.action) {
      // ОПЕРАЦИИ С ПЛАНАМИ ПОЕЗДОК
      case 'createTripPlan': {
        const { name, description } = reqData;
        const { data, error } = await supabase
          .from('trip_plans')
          .insert({ name, description })
          .select()
          .single();

        if (error) throw error;
        return new Response(JSON.stringify({ success: true, data }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'updateTripPlan': {
        const { tripPlanId, name, description } = reqData;
        const updateData: any = {};
        if (name !== undefined) updateData.name = name;
        if (description !== undefined) updateData.description = description;

        const { data, error } = await supabase
          .from('trip_plans')
          .update(updateData)
          .eq('id', tripPlanId)
          .select()
          .single();

        if (error) throw error;
        return new Response(JSON.stringify({ success: true, data }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'deleteTripPlan': {
        const { tripPlanId } = reqData;
        
        // Сначала удаляем связанные места в плане
        const { error: placesError } = await supabase
          .from('trip_plan_places')
          .delete()
          .eq('trip_plan_id', tripPlanId);
        
        if (placesError) throw placesError;
        
        // Затем удаляем сам план
        const { error } = await supabase
          .from('trip_plans')
          .delete()
          .eq('id', tripPlanId);

        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'getTripPlan': {
        const { tripPlanId } = reqData;
        const { data, error } = await supabase
          .from('trip_plans')
          .select('*')
          .eq('id', tripPlanId)
          .single();

        if (error) throw error;
        return new Response(JSON.stringify({ success: true, data }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'getAllTripPlans': {
        const { data, error } = await supabase
          .from('trip_plans')
          .select('*')
          .order('created_at', { ascending: false });

        if (error) throw error;
        return new Response(JSON.stringify({ success: true, data }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      // ОПЕРАЦИИ С МЕСТАМИ В ПЛАНЕ
      case 'addPlaceToTrip': {
        const { tripPlanId, placeId, dayNumber, orderNumber } = reqData;
        const { data, error } = await supabase
          .from('trip_plan_places')
          .insert({
            trip_plan_id: tripPlanId,
            place_id: placeId,
            day_number: dayNumber,
            order_number: orderNumber
          })
          .select()
          .single();

        if (error) throw error;
        return new Response(JSON.stringify({ success: true, data }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'updateTripPlace': {
        const { tripPlaceId, dayNumber, orderNumber } = reqData;
        const updateData: any = {};
        if (dayNumber !== undefined) updateData.day_number = dayNumber;
        if (orderNumber !== undefined) updateData.order_number = orderNumber;

        const { data, error } = await supabase
          .from('trip_plan_places')
          .update(updateData)
          .eq('id', tripPlaceId)
          .select()
          .single();

        if (error) throw error;
        return new Response(JSON.stringify({ success: true, data }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'deleteTripPlace': {
        const { tripPlaceId } = reqData;
        const { error } = await supabase
          .from('trip_plan_places')
          .delete()
          .eq('id', tripPlaceId);

        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'getTripPlaces': {
        const { tripPlanId } = reqData;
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
        return new Response(JSON.stringify({ success: true, data }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      default:
        throw new Error(`Неизвестное действие: ${(reqData as any).action}`);
    }

  } catch (error) {
    console.error("Ошибка:", error.message);
    return new Response(JSON.stringify({ 
      success: false, 
      error: error.message 
    }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
