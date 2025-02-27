
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const GOOGLE_PLACES_API_KEY = Deno.env.get('GOOGLE_PLACES_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

interface SearchQuery {
  query: string;
  location: {
    lat: number;
    lng: number;
  };
}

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
    
    const { queries } = body;
    if (!queries || !Array.isArray(queries)) {
      return new Response(JSON.stringify({ error: 'Необходим массив queries' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    console.log(`Начинаем обработку ${queries.length} запросов`);
    
    // Массив для хранения обновленных мест
    const updatedPlaces = [];
    
    // Последовательная обработка каждого места
    for (let i = 0; i < queries.length; i++) {
      const query = queries[i];
      const result = await processPlaceQuery(query, supabase, i);
      if (result) {
        updatedPlaces.push(result);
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
 * Обработка одного запроса места
 */
async function processPlaceQuery(query: SearchQuery, supabase: any, index: number) {
  console.log(`[${index}] Обработка места: ${query.query}`);
  
  if (!query.query) {
    console.error(`[${index}] Пустой запрос`);
    return null;
  }

  try {
    // Шаг 1: Поиск места по запросу
    console.log(`[${index}] Шаг 1: Поиск места в Google Places API`);
    const searchUrl = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query.query)}&location=${query.location.lat},${query.location.lng}&language=ru&key=${GOOGLE_PLACES_API_KEY}`;
    
    const searchResponse = await fetch(searchUrl);
    const searchData = await searchResponse.json();
    
    console.log(`[${index}] Статус ответа поиска:`, searchData.status);
    
    if (searchData.status !== 'OK' || !searchData.results.length) {
      console.log(`[${index}] Места не найдены для запроса:`, query.query);
      return null;
    }

    // Берем первый результат
    const place = searchData.results[0];
    console.log(`[${index}] Найдено место:`, place.name);
    
    // Шаг 2: Получение детальной информации о месте
    console.log(`[${index}] Шаг 2: Получение детальной информации`);
    const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${place.place_id}&fields=name,formatted_address,geometry,rating,formatted_phone_number,website,photos,types&language=ru&key=${GOOGLE_PLACES_API_KEY}`;
    
    const detailsResponse = await fetch(detailsUrl);
    const detailsData = await detailsResponse.json();
    
    if (detailsData.status !== 'OK') {
      console.error(`[${index}] Ошибка получения деталей для места ${place.place_id}:`, detailsData.status);
      return null;
    }
    
    const placeDetails = detailsData.result;
    
    // Шаг 3: Подготовка данных для сохранения
    console.log(`[${index}] Шаг 3: Подготовка данных для сохранения`);
    
    // Получаем URL фотографий
    const photoUrls = placeDetails.photos 
      ? placeDetails.photos.slice(0, 5).map((photo: any) => {
          return `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${photo.photo_reference}&key=${GOOGLE_PLACES_API_KEY}`;
        })
      : [];

    // Округляем координаты до 5 знаков после запятой
    const latitude = parseFloat(placeDetails.geometry.location.lat.toFixed(5));
    const longitude = parseFloat(placeDetails.geometry.location.lng.toFixed(5));
    
    // Шаг 4: Проверяем, существует ли уже такое место в базе данных
    console.log(`[${index}] Шаг 4: Поиск места в базе данных`);
    
    // Ищем место по координатам (с небольшой погрешностью)
    const { data: existingPlaces } = await supabase
      .from('places')
      .select('id, name, latitude, longitude')
      .gte('latitude', latitude - 0.001)
      .lte('latitude', latitude + 0.001)
      .gte('longitude', longitude - 0.001)
      .lte('longitude', longitude + 0.001);
    
    let existingPlace = null;
    if (existingPlaces && existingPlaces.length > 0) {
      existingPlace = existingPlaces[0];
      console.log(`[${index}] Найдено существующее место в базе: ${existingPlace.name}`);
    }
    
    // Шаг 5: Сохранение/обновление места в базе данных
    console.log(`[${index}] Шаг 5: ${existingPlace ? 'Обновление' : 'Создание'} места в базе данных`);
    
    const placeData = {
      google_place_id: place.place_id,
      name: placeDetails.name,
      address: placeDetails.formatted_address,
      latitude: latitude,
      longitude: longitude,
      rating: placeDetails.rating,
      phone: placeDetails.formatted_phone_number,
      website: placeDetails.website,
      photos: photoUrls,
      types: placeDetails.types,
      place_details: detailsData.result
    };
    
    let result;
    if (existingPlace) {
      // Обновляем существующее место
      const { data, error } = await supabase
        .from('places')
        .update(placeData)
        .eq('id', existingPlace.id)
        .select('*')
        .single();
      
      if (error) {
        console.error(`[${index}] Ошибка при обновлении места:`, error);
        return null;
      }
      
      result = data;
      console.log(`[${index}] Место обновлено: ${result.name}`);
    } else {
      // Создаем новое место
      const { data, error } = await supabase
        .from('places')
        .insert(placeData)
        .select('*')
        .single();
      
      if (error) {
        console.error(`[${index}] Ошибка при создании места:`, error);
        return null;
      }
      
      result = data;
      console.log(`[${index}] Место создано: ${result.name}`);
    }
    
    return result;
  } catch (error) {
    console.error(`[${index}] Ошибка при обработке места:`, error);
    return null;
  }
}
