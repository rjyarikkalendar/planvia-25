import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const pathParts = url.pathname.split('/').filter(Boolean);
    // Last segment: "my"
    const action = pathParts[pathParts.length - 1];

    if (action !== 'my' && !url.searchParams.has('action')) {
      // Also support ?action=my
      if (url.searchParams.get('action') !== 'my') {
        return new Response(JSON.stringify({ error: 'Not found' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    // Get user from auth token
    const authHeader = req.headers.get('authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    // Create client with user's token to respect RLS
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Use service role to query plans by user_id (no RLS restrictions)
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, serviceKey);

    const lang = url.searchParams.get('lang') || 'en';
    const page = parseInt(url.searchParams.get('page') || '1');
    const size = parseInt(url.searchParams.get('size') || '20');
    const offset = (page - 1) * size;

    const { data: plans, error, count } = await adminClient
      .from('trip_plans')
      .select('id, name, description, photos, access, expires_at, created_at, updated_at, multilingual', { count: 'exact' })
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .range(offset, offset + size - 1);

    if (error) throw error;

    // Apply language from multilingual if available
    const items = (plans || []).map((plan: any) => {
      let name = plan.name;
      let description = plan.description;

      if (plan.multilingual && plan.multilingual[lang]) {
        name = plan.multilingual[lang].name || name;
        description = plan.multilingual[lang].description || description;
      }

      return {
        id: plan.id,
        name,
        description,
        photos: plan.photos || [],
        cover_photo: plan.photos?.[0] || null,
        access: plan.access,
        expires_at: plan.expires_at,
        created_at: plan.created_at,
        updated_at: plan.updated_at,
      };
    });

    return new Response(JSON.stringify({
      items,
      page,
      size,
      total: count || 0,
      totalPages: Math.ceil((count || 0) / size),
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in api-plans:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
