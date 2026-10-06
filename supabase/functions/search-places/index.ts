import "../_shared/placesNewShim.ts";

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { hasSerpApi, serpSearchPlace, serpPlaceDetails, serpPlacePhotos } from "../_shared/serpApi.ts";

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
    
    console.log(`[${index}] Step 2: Search for the place (SerpAPI-first)`);
    const searchQuery = `${placeData.name} ${placeData.address || ''}`.trim();

    let placeIdGoogle: string | null = null;
    let serpFullPlace: any = null;
    let serpPhotoUrls: string[] = [];

    if (hasSerpApi()) {
      try {
        const p = await serpSearchPlace(searchQuery, {
          lat: placeData.latitude ?? undefined,
          lng: placeData.longitude ?? undefined,
        });
        if (p?.place_id) {
          placeIdGoogle = p.place_id;
          serpFullPlace = p;
          if (p.data_id) serpPhotoUrls = await serpPlacePhotos(p.data_id, 5);
          if (serpPhotoUrls.length === 0 && p.thumbnail) serpPhotoUrls = [p.thumbnail];
        }
      } catch (e) {
        console.warn(`[${index}] SerpAPI search failed:`, String(e));
      }
    }

    // Fallback to Google Places textsearch
    if (!placeIdGoogle) {
      const locationParam = placeData.latitude && placeData.longitude
        ? `&location=${placeData.latitude},${placeData.longitude}&radius=5000`
        : '';
      const searchUrl = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(searchQuery)}${locationParam}&language=ru&key=${GOOGLE_PLACES_API_KEY}`;
      const searchResponse = await fetch(searchUrl);
      const searchData = await searchResponse.json();
      console.log(`[${index}] Google search status:`, searchData.status);
      if (searchData.status !== 'OK' || !searchData.results?.length) {
        console.log(`[${index}] Not found:`, searchQuery);
        return null;
      }
      placeIdGoogle = searchData.results[0].place_id;
    }

    console.log(`[${index}] Step 3: Fetch multilingual details`);
    const multilingual: Record<string, any> = {};

    for (const lang of languages) {
      // SerpAPI: fetch details per language when possible; else reuse the first serp result for `en`
      if (hasSerpApi()) {
        try {
          const p = (serpFullPlace && lang === 'en') ? serpFullPlace : await serpPlaceDetails(placeIdGoogle!, lang);
          if (p) {
            multilingual[lang] = {
              name: p.name,
              address: p.address || '',
              description: p.description || '',
              place_details: {
                name: p.name,
                formatted_address: p.address,
                formatted_phone_number: p.phone,
                website: p.website,
                rating: p.rating,
                types: p.types,
                geometry: p.latitude != null && p.longitude != null ? { location: { lat: p.latitude, lng: p.longitude } } : undefined,
              },
            };
            continue;
          }
        } catch (e) {
          console.warn(`[${index}] SerpAPI details ${lang} failed:`, String(e));
        }
      }

      // Google fallback per language
      const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeIdGoogle}&fields=name,formatted_address,geometry,rating,formatted_phone_number,website,photos,types,editorial_summary&language=${lang}&key=${GOOGLE_PLACES_API_KEY}`;
      const detailsResponse = await fetch(detailsUrl);
      const detailsData = await detailsResponse.json();
      if (detailsData.status !== 'OK') {
        console.error(`[${index}] Google details ${lang} error:`, detailsData.status);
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

    console.log(`[${index}] Step 4: Photos`);

    const mainPlaceDetails = multilingual[languages[0]]?.place_details || {};
    let photoUrls: string[] = serpPhotoUrls;
    if (photoUrls.length === 0 && Array.isArray(mainPlaceDetails.photos)) {
      photoUrls = mainPlaceDetails.photos.slice(0, 5).map((photo: any) =>
        `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${photo.photo_reference}&key=${GOOGLE_PLACES_API_KEY}`
      );
    }

    const geometry = mainPlaceDetails.geometry || {};
    const latitude = geometry.location ? parseFloat(geometry.location.lat.toFixed(5)) : null;
    const longitude = geometry.location ? parseFloat(geometry.location.lng.toFixed(5)) : null;
    
    console.log(`[${index}] Шаг 5: Обновление места в базе данных`);
    
    const placeDataToUpdate = {
      google_place_id: placeIdGoogle,
      name: multilingual.ru?.name || multilingual.en?.name || placeData.name,
      address: multilingual.ru?.address || multilingual.en?.address || '',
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
