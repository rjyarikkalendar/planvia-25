
import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
};

interface GetTripsParams {
  page?: number;
  limit?: number;
  orderBy?: string;
  orderDirection?: 'asc' | 'desc';
  search?: string;
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const params: GetTripsParams = {
      page: parseInt(url.searchParams.get('page') || '1'),
      limit: parseInt(url.searchParams.get('limit') || '8'),
      orderBy: url.searchParams.get('orderBy') || 'created_at',
      orderDirection: (url.searchParams.get('orderDirection') || 'desc') as 'asc' | 'desc',
      search: url.searchParams.get('search') || undefined
    };

    console.log("Request params:", params);

    const offset = (params.page - 1) * params.limit;

    // Get Supabase connection details from environment
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Missing environment variables for Supabase connection');
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    // Build the base query
    let query = supabase
      .from('trip_plans')
      .select(`
        *,
        trip_plan_places (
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
            multilingual,
            place_details,
            created_at,
            updated_at
          )
        )
      `, { count: 'exact' });

    // Add search if provided
    if (params.search) {
      query = query.ilike('name', `%${params.search}%`);
    }

    // Add ordering
    query = query.order(params.orderBy, {
      ascending: params.orderDirection === 'asc'
    });

    // Add pagination
    query = query.range(offset, offset + params.limit - 1);

    // Execute query
    const { data: trips, error: tripsError, count } = await query;

    if (tripsError) {
      console.error('Query error:', tripsError);
      throw tripsError;
    }

    console.log(`Retrieved ${trips?.length || 0} trips out of ${count} total`);

    // Transform data to group places by days
    const transformedTrips = trips?.map(trip => {
      const { trip_plan_places, ...tripData } = trip;
      
      // Group places by day_number
      const placesByDay = (trip_plan_places || []).reduce((acc: any, tripPlace: any) => {
        const dayNumber = tripPlace.day_number;
        if (!acc[dayNumber]) {
          acc[dayNumber] = [];
        }
        acc[dayNumber].push({
          id: tripPlace.id,
          day_number: tripPlace.day_number,
          order_number: tripPlace.order_number,
          place: tripPlace.place
        });
        return acc;
      }, {});

      // Convert to days array format
      const days = Object.keys(placesByDay)
        .map(Number)
        .sort((a, b) => a - b)
        .map(dayNumber => ({
          day: dayNumber,
          places: placesByDay[dayNumber].sort((a: any, b: any) => a.order_number - b.order_number)
        }));

      return {
        ...tripData,
        days
      };
    }) || [];

    return new Response(JSON.stringify({
      success: true,
      data: transformedTrips,
      pagination: {
        currentPage: params.page,
        totalPages: Math.ceil((count || 0) / params.limit),
        totalItems: count,
        itemsPerPage: params.limit
      }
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
