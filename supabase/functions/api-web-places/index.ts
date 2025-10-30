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
    const { placeId, lang } = await req.json();
    
    console.log("Request params:", { placeId, lang });

    // Get Supabase connection details from environment
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Missing environment variables for Supabase connection');
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    // Получаем место по ID
    const { data: place, error: placeError } = await supabase
      .from('places')
      .select('*')
      .eq('id', placeId)
      .single();

    if (placeError) {
      console.error('Error fetching place:', placeError);
      throw placeError;
    }

    // Локализуем данные
    const localizedPlace = localizeContent(place, lang || 'en');

    return new Response(JSON.stringify({
      success: true,
      data: localizedPlace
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
