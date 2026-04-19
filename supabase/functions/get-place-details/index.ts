import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};

const SUPPORTED_LANGS = new Set(['en', 'ru', 'es']);

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const placeId = url.searchParams.get('id');
    const langParam = url.searchParams.get('lang') || 'en';
    const lang = SUPPORTED_LANGS.has(langParam) ? langParam : 'en';

    if (!placeId) {
      return new Response(JSON.stringify({ error: 'Missing required query parameter: id' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Basic UUID sanity check
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(placeId)) {
      return new Response(JSON.stringify({ error: 'Invalid place id format' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceKey);

    const { data: place, error } = await supabase
      .from('places')
      .select('id, name, description, address, phone, website, photos, rating, types, latitude, longitude, multilingual, google_place_id')
      .eq('id', placeId)
      .maybeSingle();

    if (error) {
      console.error('[get-place-details] DB error:', error);
      throw error;
    }

    if (!place) {
      return new Response(JSON.stringify({ error: 'Place not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Apply localization from multilingual jsonb
    let name = place.name;
    let description = place.description;
    let address = place.address;
    const ml = (place.multilingual ?? {}) as Record<string, { name?: string; description?: string; address?: string }>;
    const tr = ml[lang] || ml.en || Object.values(ml)[0];
    if (tr) {
      name = tr.name || name;
      description = tr.description || description;
      address = tr.address || address;
    }

    return new Response(JSON.stringify({
      id: place.id,
      name,
      description,
      address,
      phone: place.phone,
      website: place.website,
      photos: place.photos || [],
      rating: place.rating,
      types: place.types || [],
      latitude: place.latitude,
      longitude: place.longitude,
      google_place_id: place.google_place_id,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('[get-place-details] Error:', e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
