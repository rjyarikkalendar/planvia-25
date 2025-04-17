
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const GOOGLE_PLACES_API_KEY = Deno.env.get('GOOGLE_PLACES_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

// Поддерживаемые языки
const SUPPORTED_LANGUAGES = ['en', 'es', 'ru'];

serve(async (req) => {
  // Обработка CORS запросов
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
    // Инициализация Supabase клиента
    const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)
    
    // Парсинг тела запроса
    let body;
    try {
      body = await req.json();
    } catch (e) {
      console.error('Ошибка при парсинге JSON:', e);
      return new Response(JSON.stringify({ error: 'Неверный формат JSON' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
    
    const { place_ids } = body;
    if (!place_ids || !Array.isArray(place_ids)) {
      return new Response(JSON.stringify({ error: 'Необходим массив UUID мест (place_ids)' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    console.log(`Начинаем обработку ${place_ids.length} мест`);
    
    // Массив для хранения обновленных мест
    const updatedPlaces = [];
    
    // Последовательная обработка каждого места по UUID
    for (let i = 0; i < place_ids.length; i++) {
      const placeId = place_ids[i];
      const updatedPlace = await processPlaceById(placeId, supabase, i);
      if (updatedPlace) {
        updatedPlaces.push(updatedPlace);
      }
    }
    
    console.log(`Обработано мест: ${updatedPlaces.length}`);
    
    // Возвращаем результат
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

/**
 * Обработка места по его UUID с многоязычной поддержкой
 */
async function processPlaceById(placeId: string, supabase: any, index: number) {
  console.log(`[${index}] Обработка места с UUID: ${placeId}`);
  
  if (!placeId) {
    console.error(`[${index}] Пустой UUID места`);
    return null;
  }

  try {
    // Шаг 1: Получение информации о месте из базы данных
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
    
    // Шаг 2: Поиск места в Google Places API (Text Search)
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

    // Берем первый результат как наиболее релевантный
    const place = searchData.results[0];
    console.log(`[${index}] Найдено место в Google:`, place.name);
    
    // Шаг 3: Получение детальной информации о месте на всех языках
    console.log(`[${index}] Шаг 3: Получение детальной информации на всех языках`);
    
    // Объект для хранения данных на разных языках
    const multilingual = {};
    
    // Получаем данные для каждого поддерживаемого языка
    for (const lang of SUPPORTED_LANGUAGES) {
      const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${place.place_id}&fields=name,formatted_address,geometry,rating,formatted_phone_number,website,photos,types,editorial_summary&language=${lang}&key=${GOOGLE_PLACES_API_KEY}`;
      
      const detailsResponse = await fetch(detailsUrl);
      const detailsData = await detailsResponse.json();
      
      if (detailsData.status !== 'OK') {
        console.error(`[${index}] Ошибка получения деталей для места ${place.place_id} на языке ${lang}:`, detailsData.status);
        continue;
      }
      
      const placeDetails = detailsData.result;
      
      // Сохраняем данные для этого языка
      multilingual[lang] = {
        name: placeDetails.name,
        address: placeDetails.formatted_address,
        description: placeDetails.editorial_summary?.overview || '',
        place_details: placeDetails,
      };
    }
    
    // Шаг 4: Получение фотографий места
    console.log(`[${index}] Шаг 4: Получение фотографий места`);
    
    // Получаем URL фотографий из первого языкового результата (фото одинаковы для всех языков)
    const mainPlaceDetails = multilingual[SUPPORTED_LANGUAGES[0]]?.place_details || {};
    const photoUrls = mainPlaceDetails.photos 
      ? mainPlaceDetails.photos.slice(0, 5).map((photo: any) => {
          return `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${photo.photo_reference}&key=${GOOGLE_PLACES_API_KEY}`;
        })
      : [];

    // Округляем координаты до 5 знаков после запятой для единообразия
    const geometry = mainPlaceDetails.geometry || {};
    const latitude = geometry.location ? parseFloat(geometry.location.lat.toFixed(5)) : null;
    const longitude = geometry.location ? parseFloat(geometry.location.lng.toFixed(5)) : null;
    
    // Шаг 5: Обновление места в базе данных
    console.log(`[${index}] Шаг 5: Обновление места в базе данных`);
    
    const placeDataToUpdate = {
      google_place_id: place.place_id,
      name: multilingual.ru?.name || place.name,  // Берем русское имя по умолчанию
      address: multilingual.ru?.address || '',    // Берем русский адрес по умолчанию
      latitude: latitude,
      longitude: longitude,
      rating: mainPlaceDetails.rating,
      phone: mainPlaceDetails.formatted_phone_number,
      website: mainPlaceDetails.website,
      photos: photoUrls,
      types: mainPlaceDetails.types,
      description: multilingual.ru?.description || '',  // Берем русское описание по умолчанию
      multilingual: multilingual,  // Сохраняем весь многоязычный объект
      place_details: mainPlaceDetails
    };
    
    // Обновляем место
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
