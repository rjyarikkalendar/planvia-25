import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-api-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface PlaceInput {
  google_place_id: string;
  lat: number;
  lng: number;
  rating: number | null;
  types: string[];
  photos: string[];
  name: string;
  address: string;
  description: string | null;
}

interface DayInput {
  day: number;
  places: PlaceInput[];
}

interface TripPlanInput {
  name: string;
  description: string | null;
  photos: string[];
  cover_photo: string | null;
  daysCount: number;
  placesCount: number;
  days: DayInput[];
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // Verify API key (optional security layer)
    const apiKey = req.headers.get('x-api-key');
    const expectedApiKey = Deno.env.get('N8N_API_KEY');
    
    if (expectedApiKey && apiKey !== expectedApiKey) {
      return new Response(
        JSON.stringify({ success: false, error: 'Unauthorized' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (req.method !== 'POST') {
      return new Response(
        JSON.stringify({ success: false, error: 'Method not allowed' }),
        { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const body: TripPlanInput = await req.json();
    console.log('Received trip plan:', body.name, 'with', body.daysCount, 'days');

    // Collect all places from all days
    const allPlaces: { place: PlaceInput; dayNumber: number; orderNumber: number }[] = [];
    for (const day of body.days) {
      day.places.forEach((place, index) => {
        allPlaces.push({
          place,
          dayNumber: day.day,
          orderNumber: index + 1
        });
      });
    }

    // Step 1: Upsert all places
    const placeIdMap: Record<string, string> = {}; // google_place_id -> db id
    
    for (const { place } of allPlaces) {
      // Check if place already exists by google_place_id
      const { data: existingPlace } = await supabase
        .from('places')
        .select('id')
        .eq('google_place_id', place.google_place_id)
        .maybeSingle();

      if (existingPlace) {
        placeIdMap[place.google_place_id] = existingPlace.id;
        console.log('Place already exists:', place.name, existingPlace.id);
        
        // Update place data if needed
        await supabase
          .from('places')
          .update({
            name: place.name,
            address: place.address,
            description: place.description,
            latitude: place.lat,
            longitude: place.lng,
            rating: place.rating,
            types: place.types,
            photos: place.photos?.length > 0 ? place.photos : undefined,
            updated_at: new Date().toISOString()
          })
          .eq('id', existingPlace.id);
      } else {
        // Insert new place
        const { data: newPlace, error: placeError } = await supabase
          .from('places')
          .insert({
            google_place_id: place.google_place_id,
            name: place.name,
            address: place.address,
            description: place.description,
            latitude: place.lat,
            longitude: place.lng,
            rating: place.rating,
            types: place.types,
            photos: place.photos || []
          })
          .select('id')
          .single();

        if (placeError) {
          console.error('Error inserting place:', place.name, placeError);
          throw placeError;
        }

        placeIdMap[place.google_place_id] = newPlace.id;
        console.log('Created new place:', place.name, newPlace.id);
      }
    }

    // Step 2: Create trip plan
    const tripPhotos = body.photos || [];
    if (body.cover_photo) {
      tripPhotos.unshift(body.cover_photo);
    }

    const { data: tripPlan, error: tripError } = await supabase
      .from('trip_plans')
      .insert({
        name: body.name,
        description: body.description,
        photos: tripPhotos,
        access: 'ALL'
      })
      .select('id')
      .single();

    if (tripError) {
      console.error('Error creating trip plan:', tripError);
      throw tripError;
    }

    console.log('Created trip plan:', tripPlan.id);

    // Step 3: Create trip_plan_places links
    const tripPlanPlaces = allPlaces.map(({ place, dayNumber, orderNumber }) => ({
      trip_plan_id: tripPlan.id,
      place_id: placeIdMap[place.google_place_id],
      day_number: dayNumber,
      order_number: orderNumber
    }));

    const { error: linkError } = await supabase
      .from('trip_plan_places')
      .insert(tripPlanPlaces);

    if (linkError) {
      console.error('Error linking places to trip plan:', linkError);
      throw linkError;
    }

    console.log('Linked', tripPlanPlaces.length, 'places to trip plan');

    // Step 4: Trigger image migration for new places
    const placeIdsToMigrate = Object.values(placeIdMap);
    let migrationResult = null;

    if (placeIdsToMigrate.length > 0) {
      try {
        // Call migrate-place-images function
        const migrateResponse = await fetch(
          `${supabaseUrl}/functions/v1/migrate-place-images`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${supabaseServiceKey}`
            },
            body: JSON.stringify({ placeIds: placeIdsToMigrate })
          }
        );
        
        if (migrateResponse.ok) {
          migrationResult = await migrateResponse.json();
          console.log('Image migration triggered:', migrationResult);
        } else {
          console.warn('Image migration failed:', await migrateResponse.text());
        }
      } catch (migrationError) {
        console.warn('Could not trigger image migration:', migrationError);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          tripPlanId: tripPlan.id,
          placesCreated: Object.keys(placeIdMap).length,
          linksCreated: tripPlanPlaces.length,
          imageMigration: migrationResult
        }
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );

  } catch (error) {
    console.error('Error processing request:', error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
