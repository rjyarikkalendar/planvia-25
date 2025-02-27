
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

// Функция для округления координат до тысячной
const roundCoordinate = (coordinate: number): number => {
  return Math.round(coordinate * 1000) / 1000;
};

// Функция для проверки близости координат с погрешностью
const isNearby = (lat1: number, lng1: number, lat2: number, lng2: number, tolerance = 0.001) => {
  const roundedLat1 = roundCoordinate(lat1);
  const roundedLng1 = roundCoordinate(lng1);
  const roundedLat2 = roundCoordinate(lat2);
  const roundedLng2 = roundCoordinate(lng2);

  return roundedLat1 === roundedLat2 && roundedLng1 === roundedLng2;
};

// Функция для обновления названия места
const updatePlaceName = (existingName: string, newName: string): string => {
  // Если названия идентичны, оставляем как есть
  if (existingName === newName) {
    return existingName;
  }

  // Проверяем, есть ли уже это название в скобках
  if (existingName.includes(`(${newName})`)) {
    return existingName;
  }

  // Если название уже содержит скобки, добавляем новое название, если его там нет
  const existingNames = existingName.split('(').map(n => n.replace(')', '').trim());
  if (!existingNames.includes(newName)) {
    return `${existingName} (${newName})`;
  }

  return existingName;
};

serve(async (req) => {
  console.log('Received request:', req.method);
  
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
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json'
      }
    });
  }

  try {
    const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)
    
    let body;
    try {
      body = await req.json();
    } catch (e) {
      console.error('Error parsing request body:', e);
      return new Response(
        JSON.stringify({ error: 'Invalid JSON in request body' }),
        { 
          status: 400,
          headers: { 
            ...corsHeaders,
            'Content-Type': 'application/json' 
          } 
        }
      );
    }
    
    const { queries } = body;

    if (!queries || !Array.isArray(queries)) {
      return new Response(
        JSON.stringify({ error: 'Queries array is required' }),
        { 
          status: 400,
          headers: { 
            ...corsHeaders,
            'Content-Type': 'application/json' 
          } 
        }
      );
    }

    console.log(`Processing ${queries.length} queries`);
    
    const searchPromises = queries.map(async (searchQuery: SearchQuery) => {
      const { query, location } = searchQuery;
      
      if (!query) {
        console.error('Invalid query:', searchQuery);
        return null;
      }

      // Используем текстовый поиск вместо поиска по радиусу
      const searchUrl = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&location=${location.lat},${location.lng}&language=ru&key=${GOOGLE_PLACES_API_KEY}`
      
      console.log('Searching for place:', query);
      
      const searchResponse = await fetch(searchUrl);
      const searchData = await searchResponse.json();
      
      console.log('Search response status:', searchData.status);
      console.log('Results count:', searchData.results?.length || 0);
      
      if (searchData.status !== 'OK' || !searchData.results.length) {
        console.log('No results found for query:', query);
        return null;
      }

      // Получаем первый результат поиска
      const place = searchData.results[0];
      
      // Получаем полные детали места
      const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${place.place_id}&fields=name,formatted_address,geometry,rating,formatted_phone_number,website,photos,types&language=ru&key=${GOOGLE_PLACES_API_KEY}`;
      const detailsResponse = await fetch(detailsUrl);
      const detailsData = await detailsResponse.json();

      if (detailsData.status !== 'OK') {
        console.error(`Error fetching details for place ${place.place_id}:`, detailsData.status);
        return null;
      }

      const placeDetails = detailsData.result;
      console.log('Got details for:', placeDetails.name);

      // Формируем URL'ы фотографий
      const photoUrls = placeDetails.photos 
        ? placeDetails.photos.slice(0, 5).map((photo: any) => {
            return `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${photo.photo_reference}&key=${GOOGLE_PLACES_API_KEY}`;
          })
        : [];

      // Округляем координаты до тысячной
      const roundedLat = roundCoordinate(placeDetails.geometry.location.lat);
      const roundedLng = roundCoordinate(placeDetails.geometry.location.lng);

      // Сначала ищем место по округленным координатам
      const { data: existingPlaces } = await supabase
        .from('places')
        .select('id, name, latitude, longitude')
        .not('latitude', 'is', null)
        .not('longitude', 'is', null);

      let existingPlace = null;
      
      if (existingPlaces) {
        // Ищем место с идентичными округленными координатами
        existingPlace = existingPlaces.find(p => 
          isNearby(p.latitude, p.longitude, placeDetails.geometry.location.lat, placeDetails.geometry.location.lng)
        );
      }

      // Подготавливаем данные для обновления/создания
      const placeData = {
        google_place_id: place.place_id,
        name: existingPlace 
          ? updatePlaceName(existingPlace.name, placeDetails.name)
          : placeDetails.name,
        address: placeDetails.formatted_address,
        latitude: roundedLat,
        longitude: roundedLng,
        rating: placeDetails.rating,
        phone: placeDetails.formatted_phone_number,
        website: placeDetails.website,
        photos: photoUrls,
        types: placeDetails.types,
        place_details: detailsData.result // Сохраняем полный JSON ответа
      };

      let result;
      if (existingPlace) {
        // Обновляем существующее место
        const { data, error } = await supabase
          .from('places')
          .update(placeData)
          .eq('id', existingPlace.id)
          .select()
          .single();

        if (error) {
          console.error('Error updating place:', error);
          return null;
        }
        result = data;
        console.log('Updated existing place:', placeData.name, 'with coordinates', roundedLat, roundedLng);
      } else {
        // Создаем новое место
        const { data, error } = await supabase
          .from('places')
          .insert(placeData)
          .select()
          .single();

        if (error) {
          console.error('Error creating place:', error);
          return null;
        }
        result = data;
        console.log('Created new place:', placeData.name, 'with coordinates', roundedLat, roundedLng);
      }

      return result;
    });

    // Ждем завершения всех запросов
    const allResults = await Promise.all(searchPromises);
    const validResults = allResults.filter(Boolean);
    console.log('Total places processed:', validResults.length);

    return new Response(
      JSON.stringify({ places: validResults }),
      { 
        headers: { 
          ...corsHeaders,
          'Content-Type': 'application/json' 
        } 
      }
    );

  } catch (error) {
    console.error('Error in search-places function:', error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        status: 500,
        headers: { 
          ...corsHeaders,
          'Content-Type': 'application/json' 
        } 
      }
    );
  }
});
