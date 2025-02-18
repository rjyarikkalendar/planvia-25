
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const GOOGLE_PLACES_API_KEY = Deno.env.get('GOOGLE_PLACES_API_KEY')
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const supabase = createClient(SUPABASE_URL!, SUPABASE_SERVICE_ROLE_KEY!)
    const { query, location } = await req.json()

    if (!query || !location) {
      throw new Error('Query and location are required')
    }

    // Поиск мест через Google Places API
    const searchUrl = `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(query)}&location=${location.lat},${location.lng}&radius=5000&key=${GOOGLE_PLACES_API_KEY}`
    
    const searchResponse = await fetch(searchUrl)
    const searchData = await searchResponse.json()

    if (searchData.status !== 'OK') {
      throw new Error(`Google Places API error: ${searchData.status}`)
    }

    // Обработка результатов и сохранение в базу данных
    const places = await Promise.all(searchData.results.map(async (place: any) => {
      // Получение детальной информации о месте
      const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${place.place_id}&fields=name,formatted_address,geometry,rating,formatted_phone_number,website,photos,types&key=${GOOGLE_PLACES_API_KEY}`
      const detailsResponse = await fetch(detailsUrl)
      const detailsData = await detailsResponse.json()

      if (detailsData.status !== 'OK') {
        console.error(`Error fetching details for place ${place.place_id}:`, detailsData.status)
        return null
      }

      const placeDetails = detailsData.result
      
      // Подготовка данных для сохранения
      const placeData = {
        google_place_id: place.place_id,
        name: placeDetails.name,
        address: placeDetails.formatted_address,
        latitude: placeDetails.geometry.location.lat,
        longitude: placeDetails.geometry.location.lng,
        rating: placeDetails.rating,
        phone: placeDetails.formatted_phone_number,
        website: placeDetails.website,
        types: placeDetails.types,
        photos: placeDetails.photos 
          ? placeDetails.photos.map((photo: any) => 
              `https://maps.googleapis.com/maps/api/place/photo?maxwidth=400&photo_reference=${photo.photo_reference}&key=${GOOGLE_PLACES_API_KEY}`
            )
          : []
      }

      // Сохранение или обновление места в базе данных
      const { data, error } = await supabase
        .from('places')
        .upsert(placeData, {
          onConflict: 'google_place_id',
          returning: 'minimal'
        })

      if (error) {
        console.error('Error saving place to database:', error)
        return null
      }

      return placeData
    }))

    // Фильтруем null значения и возвращаем результат
    const validPlaces = places.filter(Boolean)

    return new Response(
      JSON.stringify({ places: validPlaces }),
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
