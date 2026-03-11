import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log('[api-plans] Request received');

    // Get user from auth token
    const authHeader = req.headers.get('authorization');
    if (!authHeader) {
      console.log('[api-plans] No auth header');
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const token = authHeader.replace('Bearer ', '');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    // Create client with user's token
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: userError } = await userClient.auth.getUser(token);
    if (userError || !user) {
      console.error('[api-plans] Auth error:', userError);
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    console.log('[api-plans] User authenticated:', user.id);

    // Use service role to query plans by user_id
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const adminClient = createClient(supabaseUrl, serviceKey);

    const url = new URL(req.url);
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

    if (error) {
      console.error('[api-plans] DB error:', error);
      throw error;
    }

    console.log(`[api-plans] Found ${plans?.length || 0} plans for user ${user.id}`);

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
    console.error('[api-plans] Error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
