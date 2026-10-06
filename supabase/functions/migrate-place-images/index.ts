import "../_shared/placesNewShim.ts";
import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const GOOGLE_PLACES_API_KEY = (Deno.env.get("GOOGLE_API_KEY") ?? Deno.env.get("GOOGLE_PLACES_API_KEY"));

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

function withCors(body: string | null, init: ResponseInit = {}) {
  const headers = new Headers(init.headers || {});
  for (const [k, v] of Object.entries(corsHeaders)) {
    if (!headers.has(k)) headers.set(k, v);
  }
  return new Response(body, { ...init, headers });
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return withCors(null, { status: 204 });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      throw new Error('Missing required environment variables');
    }

    const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: { persistSession: false }
    });

    const url = new URL(req.url);
    const limit = parseInt(url.searchParams.get('limit') || '100');
    const placeId = url.searchParams.get('placeId');
    
    let placeIds: string[] = [];
    if (req.method === 'POST') {
      try {
        const body = await req.json();
        if (body.placeIds && Array.isArray(body.placeIds)) {
          placeIds = body.placeIds;
        }
      } catch {
        // No body or invalid JSON
      }
    }

    console.log(`[migrate-place-images] Starting migration with limit: ${limit}, placeId: ${placeId || 'all'}, placeIds: ${placeIds.length || 0}`);

    let query = supabase
      .from('places')
      .select('id, name, photos, google_place_id')
      .not('photos', 'is', null);

    if (placeIds.length > 0) {
      query = query.in('id', placeIds);
    } else if (placeId) {
      query = query.eq('id', placeId);
    }

    const { data: places, error: placesError } = await query.limit(limit);

    if (placesError) {
      throw new Error(`Failed to fetch places: ${placesError.message}`);
    }

    console.log(`[migrate-place-images] Found ${places?.length || 0} places to process`);

    const results: any[] = [];
    const storageBaseUrl = `${supabaseUrl}/storage/v1/object/public/images`;

    for (const place of places || []) {
      if (!place.photos || place.photos.length === 0) continue;

      // Check if all photos are already in storage
      const allInStorage = place.photos.every((u: string) =>
        u.includes(supabaseUrl) || u.includes('supabase.co/storage')
      );
      if (allInStorage) {
        results.push({ placeId: place.id, placeName: place.name, status: 'already_migrated' });
        continue;
      }

      // External photos detected — fetch fresh ones from Google Places API
      console.log(`[migrate-place-images] Place "${place.name}" has external photos, fetching fresh from Google`);

      let googlePlaceId = place.google_place_id;

      // If no google_place_id, search for it
      if (!googlePlaceId) {
        if (!GOOGLE_PLACES_API_KEY) {
          console.warn(`[migrate-place-images] No GOOGLE_PLACES_API_KEY, skipping "${place.name}"`);
          results.push({ placeId: place.id, placeName: place.name, status: 'no_api_key' });
          continue;
        }
        const searchUrl = `https://maps.googleapis.com/maps/api/place/findplacefromtext/json?input=${encodeURIComponent(place.name)}&inputtype=textquery&fields=place_id&key=${GOOGLE_PLACES_API_KEY}`;
        const searchRes = await fetch(searchUrl);
        const searchData = await searchRes.json();
        if (!searchData.candidates?.[0]?.place_id) {
          console.warn(`[migrate-place-images] Google search found nothing for "${place.name}"`);
          results.push({ placeId: place.id, placeName: place.name, status: 'not_found' });
          continue;
        }
        googlePlaceId = searchData.candidates[0].place_id;
        // Save google_place_id for future
        await supabase.from('places').update({ google_place_id: googlePlaceId }).eq('id', place.id);
      }

      if (!GOOGLE_PLACES_API_KEY) {
        results.push({ placeId: place.id, placeName: place.name, status: 'no_api_key' });
        continue;
      }

      // Get fresh photos from Google Place Details
      const detailsUrl = `https://maps.googleapis.com/maps/api/place/details/json?place_id=${googlePlaceId}&fields=photos&key=${GOOGLE_PLACES_API_KEY}`;
      const detailsRes = await fetch(detailsUrl);
      const detailsData = await detailsRes.json();

      const googlePhotos = detailsData.result?.photos?.slice(0, 3) || [];
      if (googlePhotos.length === 0) {
        console.warn(`[migrate-place-images] No photos from Google for "${place.name}"`);
        results.push({ placeId: place.id, placeName: place.name, status: 'no_google_photos' });
        continue;
      }

      // Download fresh Google photos to storage
      const newPhotoUrls: string[] = [];
      for (let i = 0; i < googlePhotos.length; i++) {
        try {
          const photoRef = googlePhotos[i].photo_reference;
          if (!photoRef) continue;

          const photoUrl = `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${photoRef}&key=${GOOGLE_PLACES_API_KEY}`;
          const photoRes = await fetch(photoUrl);
          if (!photoRes.ok) continue;

          const contentType = photoRes.headers.get('content-type') || 'image/jpeg';
          const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
          const blob = await photoRes.blob();
          const buffer = new Uint8Array(await blob.arrayBuffer());

          const fileName = `places/${place.id}/${i + 1}.${ext}`;
          const { error: uploadError } = await supabase.storage
            .from('images')
            .upload(fileName, buffer, { contentType, upsert: true });

          if (uploadError) {
            console.warn(`[migrate-place-images] Upload failed: ${fileName}`, uploadError.message);
            continue;
          }

          newPhotoUrls.push(`${storageBaseUrl}/${fileName}`);
          console.log(`[migrate-place-images] Uploaded: ${fileName}`);
        } catch (photoErr) {
          console.warn(`[migrate-place-images] Photo download error:`, photoErr);
        }
      }

      if (newPhotoUrls.length > 0) {
        const { error: updateError } = await supabase
          .from('places')
          .update({ photos: newPhotoUrls })
          .eq('id', place.id);

        if (updateError) {
          console.error(`[migrate-place-images] Update failed for ${place.id}:`, updateError);
        } else {
          console.log(`[migrate-place-images] ✅ Updated "${place.name}" with ${newPhotoUrls.length} fresh Google photos`);
        }
      }

      results.push({
        placeId: place.id,
        placeName: place.name,
        status: 'migrated',
        migratedCount: newPhotoUrls.length,
        newPhotoUrls
      });
    }

    const totalMigrated = results.filter(r => r.status === 'migrated').length;
    console.log(`[migrate-place-images] Done. ${totalMigrated} places migrated.`);

    return withCors(JSON.stringify({
      success: true,
      message: `Migration complete. ${totalMigrated} places migrated.`,
      results
    }), {
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (error) {
    console.error('[migrate-place-images] Unexpected error:', error);
    return withCors(JSON.stringify({
      success: false,
      error: String(error)
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
});