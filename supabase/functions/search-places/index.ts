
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
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)
    const { queries } = await req.json()

    if (!queries || !Array.isArray(queries)) {
      throw new Error('Queries array is required')
    }

    console.log(`Processing ${queries.length} queries`);
    const results = [];

    // Обрабатываем все запросы параллельно
    const searchPromises = queries.map(async (searchQuery: SearchQuery) => {
      const { query } = searchQuery;
      
      if (!query) {
        console.error('Invalid query:', searchQuery);
        return null;
      }

      // Используем текстовый поиск для нахождения конкретного места
      const searchUrl = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&key=${GOOGLE_PLACES_API_KEY}`
      
      console.log('Searching for place:', query);
      const searchResponse = await fetch(searchUrl)
      const searchData = await searchResponse.json()
      
      if (searchData.status !== 'OK' || !searchData.results.length) {
        console.log('No results found for query:', query);
        return null;
      }

      // Берем только первый результат, так как это должно быть самое релевантное совпадение
      const place = searchData.results[0];
      
      // Получение детальной информации о месте
      const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${place.place_id}&fields=name,formatted_address,geometry,rating,formatted_phone_number,website,photos,types&language=ru&key=${GOOGLE_PLACES_API_KEY}`
      const detailsResponse = await fetch(detailsUrl)
      const detailsData = await detailsResponse.json()

      if (detailsData.status !== 'OK') {
        console.error(`Error fetching details for place ${place.place_id}:`, detailsData.status)
        return null
      }

      const placeDetails = detailsData.result
      console.log('Got details for:', placeDetails.name);

      // Формируем URL'ы фотографий
      const photoUrls = placeDetails.photos 
        ? placeDetails.photos.slice(0, 5).map((photo: any) => {
            return `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${photo.photo_reference}&key=${GOOGLE_PLACES_API_KEY}`;
          })
        : [];

      const placeData = {
        google_place_id: place.place_id,
        name: placeDetails.name,
        address: placeDetails.formatted_address,
        latitude: placeDetails.geometry.location.lat,
        longitude: placeDetails.geometry.location.lng,
        rating: placeDetails.rating,
        phone: placeDetails.formatted_phone_number,
        website: placeDetails.website,
        photos: photoUrls,
        types: placeDetails.types
      }

      // Ищем существующее место по названию
      const { data: existingPlace } = await supabase
        .from('places')
        .select('id')
        .eq('name', placeData.name)
        .single();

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
        console.log('Updated existing place:', placeDetails.name);
      } else {
        // Создаем новое место только если не нашли существующее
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
        console.log('Created new place:', placeDetails.name);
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
    )

  } catch (error) {
    console.error('Error in search-places function:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        status: 500,
        headers: { 
          ...corsHeaders,
          'Content-Type': 'application/json' 
        } 
      }
    )
  }
})
