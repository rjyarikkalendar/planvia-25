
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
        places:trip_plan_places (
          place:places (*)
        )
      `);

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
    const { data: trips, error: tripsError } = await query;

    if (tripsError) {
      console.error('Query error:', tripsError);
      throw tripsError;
    }

    console.log(`Retrieved ${trips?.length || 0} trips`);

    // Get total count for pagination
    const { count: totalCount, error: countError } = await supabase
      .from('trip_plans')
      .select('*', { count: 'exact', head: true });

    if (countError) {
      console.error('Count error:', countError);
      throw countError;
    }

    return new Response(JSON.stringify({
      success: true,
      data: trips,
      pagination: {
        currentPage: params.page,
        totalPages: Math.ceil(totalCount / params.limit),
        totalItems: totalCount,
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
