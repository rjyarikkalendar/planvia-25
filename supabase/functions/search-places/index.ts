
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
      const { query, location } = searchQuery;
      
      if (!query || !location) {
        console.error('Invalid query:', searchQuery);
        return null;
      }

      // Сначала попробуем найти место по точным координатам
      const nearbyUrl = `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${location.lat},${location.lng}&radius=100&key=${GOOGLE_PLACES_API_KEY}`
      
      console.log('Searching nearby:', nearbyUrl);
      const nearbyResponse = await fetch(nearbyUrl)
      const nearbyData = await nearbyResponse.json()
      
      // Если поблизости ничего не нашли, ищем по текстовому запросу
      if (nearbyData.status !== 'OK' || nearbyData.results.length === 0) {
        console.log('No nearby places found, trying text search');
        const searchUrl = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&location=${location.lat},${location.lng}&radius=5000&key=${GOOGLE_PLACES_API_KEY}`
        
        const searchResponse = await fetch(searchUrl)
        const searchData = await searchResponse.json()
        
        if (searchData.status !== 'OK') {
          throw new Error(`Google Places API error: ${searchData.status}`)
        }
        
        nearbyData.results = searchData.results;
      }

      // Обработка результатов и сохранение в базу данных
      const places = await Promise.all(nearbyData.results.slice(0, 3).map(async (place: any) => {
        console.log('Processing place:', place.name);
        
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
        console.log('Types:', placeDetails.types);
        console.log('Photos count:', placeDetails.photos?.length || 0);

        // Формируем URL'ы фотографий
        const photoUrls = placeDetails.photos 
          ? placeDetails.photos.slice(0, 5).map((photo: any) => {
              const photoUrl = `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${photo.photo_reference}&key=${GOOGLE_PLACES_API_KEY}`;
              console.log('Photo URL:', photoUrl);
              return photoUrl;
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

        // Сохраняем место в базу данных
        const { data, error } = await supabase
          .from('places')
          .upsert(placeData, {
            onConflict: 'google_place_id'
          })
          .select()
          .single()

        if (error) {
          console.error('Error saving place to database:', error)
          return null
        }

        console.log('Successfully saved place:', placeDetails.name);
        return data
      }))

      return places.filter(Boolean);
    });

    // Ждем завершения всех запросов
    const allResults = await Promise.all(searchPromises);
    const validResults = allResults.filter(Boolean).flat();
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
