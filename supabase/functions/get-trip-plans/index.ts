import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Hardcoded object types and their corresponding tables
const validObjectTypes = {
  plan: {
    table: 'trip_plans'
  }
};

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const path = url.pathname.split('/').filter(Boolean);
  const objectType = path[1]; // Assuming the URL is /api/plans

  // Check if the object type is valid
  const objectInfo = validObjectTypes[objectType];
  if (!objectInfo) {
    return new Response('Invalid object type', {
      status: 400
    });
  }

  // Get app version from headers
  const appVersion = req.headers.get('X-App-Version') || 'unknown';

  if (req.method === 'GET') {
    if (path.length === 2) {
      // Get list of plans
      const { data, error } = await supabase.from(objectInfo.table).select('id, name, description, created_at, updated_at, multilingual').order('created_at', {
        ascending: false
      });

      return new Response(JSON.stringify({
        data,
        error,
        appVersion
      }), {
        headers: {
          'Content-Type': 'application/json'
        }
      });
    } else {
      // Get a specific plan by ID
      const id = path[2];
      
      // Получаем план с основными данными
      const { data: tripData, error: tripError } = await supabase
        .from(objectInfo.table)
        .select('id, name, description, created_at, updated_at, multilingual')
        .eq('id', id)
        .single();
      
      if (tripError) {
        return new Response(JSON.stringify({
          data: null,
          error: tripError,
          appVersion
        }), {
          headers: {
            'Content-Type': 'application/json'
          }
        });
      }
      
      // Получаем места с полными данными
      const { data: placesData, error: placesError } = await supabase
        .from('trip_plan_places')
        .select(`
          day_number,
          order_number,
          place:places (
            id,
            google_place_id,
            latitude,
            longitude,
            phone,
            website,
            rating,
            types,
            photos,
            created_at,
            updated_at,
            description,
            place_details,
            multilingual
          )
        `)
        .eq('trip_plan_id', id)
        .order('day_number')
        .order('order_number');
      
      if (placesError) {
        return new Response(JSON.stringify({
          data: null,
          error: placesError,
          appVersion
        }), {
          headers: {
            'Content-Type': 'application/json'
          }
        });
      }
      
      // Группируем места по дням
      const daysMap = new Map();
      
      placesData?.forEach((placeItem) => {
        const dayNumber = placeItem.day_number;
        
        if (!daysMap.has(dayNumber)) {
          daysMap.set(dayNumber, {
            day: dayNumber,
            places: []
          });
        }
        
        daysMap.get(dayNumber).places.push(placeItem.place);
      });
      
      // Преобразуем Map в отсортированный массив дней
      const days = Array.from(daysMap.values()).sort((a, b) => a.day - b.day);
      
      // Формируем финальную структуру данных
      const finalData = {
        ...tripData,
        days: days
      };
      
      return new Response(JSON.stringify({
        data: finalData,
        error: null,
        appVersion
      }), {
        headers: {
          'Content-Type': 'application/json'
        }
      });
    }
  }

  if (req.method === 'POST') {
    const body = await req.json();
    const { data, error } = await supabase.from(objectInfo.table).insert(body);

    return new Response(JSON.stringify({
      data,
      error,
      appVersion
    }), {
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }

  if (req.method === 'PUT') {
    const id = path[2]; // Get ID from the URL
    const body = await req.json();
    const { data, error } = await supabase.from(objectInfo.table).update(body).eq('id', id);

    return new Response(JSON.stringify({
      data,
      error,
      appVersion
    }), {
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }

  if (req.method === 'DELETE') {
    const id = path[2]; // Get ID from the URL
    const { data, error } = await supabase.from(objectInfo.table).delete().eq('id', id);

    return new Response(JSON.stringify({
      data,
      error,
      appVersion
    }), {
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }

  return new Response('Method Not Allowed', {
    status: 405
  });
});