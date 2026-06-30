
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

    // Создаем клиент Supabase (service role)
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Identify caller from JWT (optional for read ops)
    let callerId: string | null = null;
    let callerIsAdmin = false;
    const authHeader = req.headers.get("Authorization") || "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (jwt) {
      try {
        const userClient = createClient(supabaseUrl, supabaseAnonKey, {
          global: { headers: { Authorization: `Bearer ${jwt}` } },
        });
        const { data: u } = await userClient.auth.getUser();
        callerId = u?.user?.id ?? null;
        if (callerId) {
          const { data: roles } = await supabase
            .from("user_roles").select("role").eq("user_id", callerId);
          callerIsAdmin = (roles || []).some((r: any) => r.role === "admin");
        }
      } catch { /* ignore */ }
    }

    // Helper: check edit permission on a trip plan
    const assertCanEdit = async (tripPlanId: string): Promise<{ ok: boolean; status?: number; reason?: string }> => {
      const { data: plan } = await supabase
        .from("trip_plans").select("user_id, access").eq("id", tripPlanId).single();
      if (!plan) return { ok: false, status: 404, reason: "plan_not_found" };
      // Public plans → admin only
      if (plan.access === "ALL") {
        if (callerIsAdmin) return { ok: true };
        return { ok: false, status: 403, reason: "public_plan_admin_only" };
      }
      // Temporary plans → anyone (tied to fingerprint flow)
      if (plan.access === "TEMPORARY") return { ok: true };
      // Personal plans → owner or admin
      if (callerIsAdmin) return { ok: true };
      if (!callerId) return { ok: false, status: 401, reason: "unauthorized" };
      if (plan.user_id !== callerId) return { ok: false, status: 403, reason: "forbidden" };
      return { ok: true };
    };

    // Парсим тело запроса
    const reqData: RequestBody = await req.json();
    console.log("Полученные данные:", reqData);

    // Pre-check: editing actions must pass permission gate
    const MUTATING_PLAN_ACTIONS = new Set(["updateTripPlan", "deleteTripPlan", "addPlaceToTrip"]);
    if (MUTATING_PLAN_ACTIONS.has((reqData as any).action)) {
      const planId = (reqData as any).tripPlanId;
      if (!planId) return new Response(JSON.stringify({ success: false, error: "missing_tripPlanId" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const chk = await assertCanEdit(planId);
      if (!chk.ok) return new Response(JSON.stringify({ success: false, error: chk.reason }), { status: chk.status || 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if ((reqData as any).action === "updateTripPlace" || (reqData as any).action === "deleteTripPlace") {
      const tpid = (reqData as any).tripPlaceId;
      if (tpid) {
        const { data: row } = await supabase.from("trip_plan_places").select("trip_plan_id").eq("id", tpid).single();
        if (row?.trip_plan_id) {
          const chk = await assertCanEdit(row.trip_plan_id);
          if (!chk.ok) return new Response(JSON.stringify({ success: false, error: chk.reason }), { status: chk.status || 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
        }
      }
    }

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
