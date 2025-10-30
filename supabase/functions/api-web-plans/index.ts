import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

// Функция для получения локализованного контента
function localizeContent(item: any, lang: string) {
  if (!item) return null;
  
  // Если есть multilingual данные, используем их
  if (item.multilingual && item.multilingual[lang]) {
    return {
      ...item,
      name: item.multilingual[lang].name || item.name,
      description: item.multilingual[lang].description || item.description,
      address: item.multilingual[lang].address || item.address,
    };
  }
  
  return item;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { page, size, lang, tripPlanId } = await req.json();
    
    console.log("Request params:", { page, size, lang, tripPlanId });

    // Get Supabase connection details from environment
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Missing environment variables for Supabase connection');
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    // Если передан tripPlanId, получаем один план
    if (tripPlanId) {
      const { data: tripPlan, error: tripError } = await supabase
        .from('trip_plans')
        .select(`
          *,
          places:trip_plan_places (
            id,
            day_number,
            order_number,
            place:places (*)
          )
        `)
        .eq('id', tripPlanId)
        .single();

      if (tripError) {
        console.error('Error fetching trip plan:', tripError);
        throw tripError;
      }

      // Локализуем данные
      const localizedPlan = localizeContent(tripPlan, lang || 'en');
      
      // Локализуем места
      if (localizedPlan.places) {
        localizedPlan.places = localizedPlan.places.map((tpp: any) => ({
          ...tpp,
          place: localizeContent(tpp.place, lang || 'en')
        }));
      }

      return new Response(JSON.stringify({
        success: true,
        data: localizedPlan
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Иначе получаем список планов с пагинацией
    const currentPage = page || 1;
    const itemsPerPage = size || 8;
    const offset = (currentPage - 1) * itemsPerPage;

    const { data: trips, error: tripsError, count } = await supabase
      .from('trip_plans')
      .select(`
        *,
        places:trip_plan_places (
          id,
          day_number,
          order_number,
          place:places (*)
        )
      `, { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + itemsPerPage - 1);

    if (tripsError) {
      console.error('Error fetching trips:', tripsError);
      throw tripsError;
    }

    // Локализуем данные
    const localizedTrips = trips?.map((trip: any) => {
      const localizedTrip = localizeContent(trip, lang || 'en');
      
      // Локализуем места
      if (localizedTrip.places) {
        localizedTrip.places = localizedTrip.places.map((tpp: any) => ({
          ...tpp,
          place: localizeContent(tpp.place, lang || 'en')
        }));
      }
      
      return localizedTrip;
    });

    console.log(`Retrieved ${localizedTrips?.length || 0} trips out of ${count} total`);

    return new Response(JSON.stringify({
      success: true,
      data: localizedTrips,
      total: count
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error:', error);
    return new Response(JSON.stringify({
      success: false,
      error: error.message
    }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
