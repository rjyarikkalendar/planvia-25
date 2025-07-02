
import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

// Константы для CORS
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
};

// Интерфейс для стандартного ответа API
interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// Функция для выполнения запросов к базе данных
async function executeDbRequest<T>(
  supabase: any,
  operation: () => Promise<{ data: any; error: any }>
): Promise<ApiResponse<T>> {
  try {
    const { data, error } = await operation();
    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    console.error("Database error:", error);
    return { 
      success: false, 
      error: error.message || "Database operation failed" 
    };
  }
}

// Роутер для обработки запросов
async function handleRequest(req: Request, supabase: any) {
  const url = new URL(req.url);
  const path = url.pathname.split('/').filter(Boolean);
  const method = req.method;
  
  // Проверяем, что у нас есть как минимум ресурс (например, /api/trip_plans)
  if (path.length === 0) {
    return new Response(JSON.stringify({ 
      success: false, 
      error: "No resource specified" 
    }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Получаем название таблицы/ресурса
  const resource = path[0];
  const id = path.length > 1 ? path[1] : null;
  const subresource = path.length > 2 ? path[2] : null;

  // Обрабатываем запросы в зависимости от метода и ресурса
  switch (method) {
    case 'GET':
      if (resource === 'trip_plans') {
        if (id) {
          if (subresource === 'places') {
            // GET /api/trip_plans/:id/places
            return await getTripPlanPlaces(supabase, id);
          } else if (subresource === 'full') {
            // GET /api/trip_plans/:id/full
            return await getFullTripPlan(supabase, id);
          } else {
            // GET /api/trip_plans/:id
            return await getResourceById(supabase, 'trip_plans', id);
          }
        } else {
          // GET /api/trip_plans
          return await getAllResources(supabase, 'trip_plans');
        }
      } else if (resource === 'places') {
        if (id) {
          // GET /api/places/:id
          return await getResourceById(supabase, 'places', id);
        } else {
          // GET /api/places
          return await getAllResources(supabase, 'places');
        }
      } else if (resource === 'trip_plan_places') {
        if (id) {
          // GET /api/trip_plan_places/:id
          return await getResourceById(supabase, 'trip_plan_places', id);
        } else {
          // GET /api/trip_plan_places
          return await getAllResources(supabase, 'trip_plan_places');
        }
      }
      break;

    case 'POST':
      if (['trip_plans', 'places', 'trip_plan_places'].includes(resource)) {
        // POST /api/resource
        const body = await req.json();
        return await createResource(supabase, resource, body);
      }
      break;

    case 'PUT':
      if (['trip_plans', 'places', 'trip_plan_places'].includes(resource) && id) {
        // PUT /api/resource/:id
        const body = await req.json();
        return await updateResource(supabase, resource, id, body);
      }
      break;

    case 'DELETE':
      if (['trip_plans', 'places', 'trip_plan_places'].includes(resource) && id) {
        // DELETE /api/resource/:id
        return await deleteResource(supabase, resource, id);
      }
      break;
  }

  // Если запрос не соответствует ни одному из обработчиков
  return new Response(JSON.stringify({ 
    success: false, 
    error: "Invalid endpoint or method" 
  }), {
    status: 404,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// Обработчики для разных типов запросов

// Получение всех ресурсов
async function getAllResources(supabase: any, table: string) {
  const result = await executeDbRequest(supabase, () => {
    return supabase.from(table).select('*');
  });

  return new Response(JSON.stringify(result), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// Получение ресурса по ID
async function getResourceById(supabase: any, table: string, id: string) {
  const result = await executeDbRequest(supabase, () => {
    return supabase.from(table).select('*').eq('id', id).single();
  });

  return new Response(JSON.stringify(result), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// Получение мест для плана поездки
async function getTripPlanPlaces(supabase: any, tripPlanId: string) {
  const result = await executeDbRequest(supabase, () => {
    return supabase.from('trip_plan_places')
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
  });

  return new Response(JSON.stringify(result), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// Получение полного плана поездки с местами
async function getFullTripPlan(supabase: any, tripPlanId: string) {
  try {
    // Получаем информацию о плане
    const { data: tripData, error: tripError } = await supabase
      .from('trip_plans')
      .select('*')
      .eq('id', tripPlanId)
      .single();

    if (tripError) throw tripError;
    
    // Получаем места из плана с multilingual данными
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
          google_place_id,
          created_at,
          updated_at,
          place_details,
          multilingual
        )
      `)
      .eq('trip_plan_id', tripPlanId)
      .order('day_number')
      .order('order_number');

    if (placesError) throw placesError;

    // Группируем места по дням
    const daysMap = new Map();
    
    placesData?.forEach((placeItem: any) => {
      const dayNumber = placeItem.day_number;
      
      if (!daysMap.has(dayNumber)) {
        daysMap.set(dayNumber, {
          day: dayNumber,
          places: []
        });
      }
      
      // Формируем объект места для мобильного API
      const place = {
        id: placeItem.place.id,
        google_place_id: placeItem.place.google_place_id,
        latitude: placeItem.place.latitude,
        longitude: placeItem.place.longitude,
        phone: placeItem.place.phone,
        website: placeItem.place.website,
        rating: placeItem.place.rating,
        types: placeItem.place.types,
        photos: placeItem.place.photos,
        created_at: placeItem.place.created_at,
        updated_at: placeItem.place.updated_at,
        description: placeItem.place.description,
        place_details: placeItem.place.place_details,
        multilingual: placeItem.place.multilingual
      };
      
      daysMap.get(dayNumber).places.push(place);
    });

    // Преобразуем Map в отсортированный массив дней
    const days = Array.from(daysMap.values()).sort((a, b) => a.day - b.day);

    // Возвращаем данные в формате для мобильного API
    return new Response(JSON.stringify({ 
      success: true, 
      data: {
        id: tripData.id,
        name: tripData.name,
        description: tripData.description,
        created_at: tripData.created_at,
        updated_at: tripData.updated_at,
        multilingual: tripData.multilingual,
        days: days
      } 
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error(`Error getting full trip plan with id ${tripPlanId}:`, error);
    return new Response(JSON.stringify({ 
      success: false, 
      error: error.message || `Failed to get full trip plan with id ${tripPlanId}`
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
}

// Создание нового ресурса
async function createResource(supabase: any, table: string, data: any) {
  const result = await executeDbRequest(supabase, () => {
    return supabase.from(table).insert(data).select().single();
  });

  return new Response(JSON.stringify({
    ...result,
    message: result.success ? `${table} created successfully` : undefined
  }), {
    status: result.success ? 201 : 400,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// Обновление ресурса
async function updateResource(supabase: any, table: string, id: string, data: any) {
  const result = await executeDbRequest(supabase, () => {
    return supabase.from(table).update(data).eq('id', id).select().single();
  });

  return new Response(JSON.stringify({
    ...result,
    message: result.success ? `${table} updated successfully` : undefined
  }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// Удаление ресурса
async function deleteResource(supabase: any, table: string, id: string) {
  const result = await executeDbRequest(supabase, () => {
    return supabase.from(table).delete().eq('id', id);
  });

  return new Response(JSON.stringify({
    ...result,
    message: result.success ? `${table} deleted successfully` : undefined
  }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// Основная функция для обработки запросов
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

    // Обрабатываем запрос
    return await handleRequest(req, supabase);

  } catch (error) {
    console.error("Ошибка:", error.message);
    return new Response(JSON.stringify({ 
      success: false, 
      error: error.message 
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
