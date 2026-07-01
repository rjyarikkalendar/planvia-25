
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const GOOGLE_PLACES_API_KEY = (Deno.env.get('GOOGLE_API_KEY') ?? Deno.env.get('GOOGLE_PLACES_API_KEY'))
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...corsHeaders,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      }
    });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Метод не разрешен' }), {
      status: 405,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      }
    });
  }

  try {
    const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)
    
    const { place_ids, languages = ['ru', 'en', 'es'] } = await req.json();
    
    if (!place_ids || !Array.isArray(place_ids)) {
      return new Response(JSON.stringify({ error: 'Необходим массив UUID мест (place_ids)' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    console.log(`Начинаем обработку ${place_ids.length} мест на языках:`, languages);
    
    const updatedPlaces = [];
    
    for (let i = 0; i < place_ids.length; i++) {
      const placeId = place_ids[i];
      const updatedPlace = await processPlaceById(placeId, supabase, i, languages);
      if (updatedPlace) {
        updatedPlaces.push(updatedPlace);
      }
    }
    
    console.log(`Обработано мест: ${updatedPlaces.length}`);
    
    return new Response(JSON.stringify({ places: updatedPlaces }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  } catch (error) {
    console.error('Ошибка в функции search-places:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
});

async function processPlaceById(placeId: string, supabase: any, index: number, languages: string[]) {
  console.log(`[${index}] Обработка места с UUID: ${placeId}`);
  
  if (!placeId) {
    console.error(`[${index}] Пустой UUID места`);
    return null;
  }

  try {
    console.log(`[${index}] Шаг 1: Получение информации о месте из базы данных`);
    const { data: placeData, error: placeError } = await supabase
      .from('places')
      .select('id, name, address, latitude, longitude')
      .eq('id', placeId)
      .single();
    
    if (placeError || !placeData) {
      console.error(`[${index}] Ошибка при получении места из базы данных:`, placeError);
      return null;
    }
    
    console.log(`[${index}] Получена информация о месте:`, placeData.name);
    
    if (!placeData.name) {
      console.error(`[${index}] У места отсутствует название, невозможно выполнить поиск`);
      return null;
    }
    
    console.log(`[${index}] Шаг 2: Поиск места в Google Places API`);
    const searchQuery = `${placeData.name} ${placeData.address || ''}`.trim();
    const locationParam = placeData.latitude && placeData.longitude 
      ? `&location=${placeData.latitude},${placeData.longitude}&radius=5000` 
      : '';
    
    const searchUrl = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(searchQuery)}${locationParam}&language=ru&key=${GOOGLE_PLACES_API_KEY}`;
    
    const searchResponse = await fetch(searchUrl);
    const searchData = await searchResponse.json();
    
    console.log(`[${index}] Статус ответа поиска:`, searchData.status);
    
    if (searchData.status !== 'OK' || !searchData.results.length) {
      console.log(`[${index}] Места не найдены для запроса:`, searchQuery);
      return null;
    }

    const place = searchData.results[0];
    console.log(`[${index}] Найдено место в Google:`, place.name);
    
    console.log(`[${index}] Шаг 3: Получение детальной информации на всех языках`);
    
    const multilingual = {};
    
    // Получаем данные для каждого запрошенного языка
    for (const lang of languages) {
      const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${place.place_id}&fields=name,formatted_address,geometry,rating,formatted_phone_number,website,photos,types,editorial_summary&language=${lang}&key=${GOOGLE_PLACES_API_KEY}`;
      
      const detailsResponse = await fetch(detailsUrl);
      const detailsData = await detailsResponse.json();
      
      if (detailsData.status !== 'OK') {
        console.error(`[${index}] Ошибка получения деталей для места ${place.place_id} на языке ${lang}:`, detailsData.status);
        continue;
      }
      
      const placeDetails = detailsData.result;
      
      multilingual[lang] = {
        name: placeDetails.name,
        address: placeDetails.formatted_address,
        description: placeDetails.editorial_summary?.overview || '',
        place_details: placeDetails,
      };
    }
    
    console.log(`[${index}] Шаг 4: Получение фотографий места`);
    
    const mainPlaceDetails = multilingual[languages[0]]?.place_details || {};
    const photoUrls = mainPlaceDetails.photos 
      ? mainPlaceDetails.photos.slice(0, 5).map((photo: any) => {
          return `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${photo.photo_reference}&key=${GOOGLE_PLACES_API_KEY}`;
        })
      : [];

    const geometry = mainPlaceDetails.geometry || {};
    const latitude = geometry.location ? parseFloat(geometry.location.lat.toFixed(5)) : null;
    const longitude = geometry.location ? parseFloat(geometry.location.lng.toFixed(5)) : null;
    
    console.log(`[${index}] Шаг 5: Обновление места в базе данных`);
    
    const placeDataToUpdate = {
      google_place_id: place.place_id,
      name: multilingual.ru?.name || place.name,
      address: multilingual.ru?.address || '',
      latitude: latitude,
      longitude: longitude,
      rating: mainPlaceDetails.rating,
      phone: mainPlaceDetails.formatted_phone_number,
      website: mainPlaceDetails.website,
      photos: photoUrls,
      types: mainPlaceDetails.types,
      description: multilingual.ru?.description || '',
      multilingual: multilingual,
      place_details: mainPlaceDetails
    };
    
    const { data: updatedPlace, error: updateError } = await supabase
      .from('places')
      .update(placeDataToUpdate)
      .eq('id', placeId)
      .select('*')
      .single();
    
    if (updateError) {
      console.error(`[${index}] Ошибка при обновлении места:`, updateError);
      return null;
    }
    
    console.log(`[${index}] Место успешно обновлено: ${updatedPlace.name}`);
    return updatedPlace;
    
  } catch (error) {
    console.error(`[${index}] Ошибка при обработке места:`, error);
    return null;
  }
}
