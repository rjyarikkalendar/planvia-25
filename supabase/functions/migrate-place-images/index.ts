import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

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

    // Get optional parameters from URL or body
    const url = new URL(req.url);
    const limit = parseInt(url.searchParams.get('limit') || '100');
    const placeId = url.searchParams.get('placeId');
    
    // Support POST body with placeIds array
    let placeIds: string[] = [];
    if (req.method === 'POST') {
      try {
        const body = await req.json();
        if (body.placeIds && Array.isArray(body.placeIds)) {
          placeIds = body.placeIds;
        }
      } catch {
        // No body or invalid JSON, continue with query params
      }
    }

    console.log(`[migrate-place-images] Starting migration with limit: ${limit}, placeId: ${placeId || 'all'}, placeIds: ${placeIds.length || 0}`);

    // Get places with external photo URLs (not already migrated to storage)
    let query = supabase
      .from('places')
      .select('id, name, photos')
      .not('photos', 'is', null);

    if (placeIds.length > 0) {
      query = query.in('id', placeIds);
    } else if (placeId) {
      query = query.eq('id', placeId);
    }

    const { data: places, error: placesError } = await query.limit(limit);

    if (placesError) {
      console.error('[migrate-place-images] Error fetching places:', placesError);
      throw new Error(`Failed to fetch places: ${placesError.message}`);
    }

    console.log(`[migrate-place-images] Found ${places?.length || 0} places to process`);

    const results: any[] = [];
    const storageBaseUrl = `${supabaseUrl}/storage/v1/object/public/images`;

    for (const place of places || []) {
      if (!place.photos || place.photos.length === 0) {
        continue;
      }

      const newPhotoUrls: string[] = [];
      let migratedCount = 0;

      for (let i = 0; i < place.photos.length; i++) {
        const photoUrl = place.photos[i];

        // Skip if already in Supabase storage
        if (photoUrl.includes(supabaseUrl) || photoUrl.includes('supabase.co/storage')) {
          newPhotoUrls.push(photoUrl);
          continue;
        }

        try {
          console.log(`[migrate-place-images] Downloading: ${photoUrl}`);
          
          // Download the image
          const response = await fetch(photoUrl);
          if (!response.ok) {
            console.warn(`[migrate-place-images] Failed to download: ${photoUrl}`);
            newPhotoUrls.push(photoUrl); // Keep original URL
            continue;
          }

          const contentType = response.headers.get('content-type') || 'image/jpeg';
          const extension = contentType.includes('png') ? 'png' : 
                           contentType.includes('webp') ? 'webp' : 'jpg';
          
          const imageBlob = await response.blob();
          const arrayBuffer = await imageBlob.arrayBuffer();
          const uint8Array = new Uint8Array(arrayBuffer);

          // Upload to Supabase Storage
          const fileName = `places/${place.id}/${i + 1}.${extension}`;
          
          const { data: uploadData, error: uploadError } = await supabase.storage
            .from('images')
            .upload(fileName, uint8Array, {
              contentType,
              upsert: true
            });

          if (uploadError) {
            console.error(`[migrate-place-images] Upload error:`, uploadError);
            newPhotoUrls.push(photoUrl); // Keep original URL
            continue;
          }

          // Get public URL
          const newUrl = `${storageBaseUrl}/${fileName}`;
          newPhotoUrls.push(newUrl);
          migratedCount++;
          
          console.log(`[migrate-place-images] Uploaded: ${fileName}`);
        } catch (err) {
          console.error(`[migrate-place-images] Error processing image:`, err);
          newPhotoUrls.push(photoUrl); // Keep original URL on error
        }
      }

      // Update place with new photo URLs
      if (migratedCount > 0) {
        const { error: updateError } = await supabase
          .from('places')
          .update({ photos: newPhotoUrls })
          .eq('id', place.id);

        if (updateError) {
          console.error(`[migrate-place-images] Failed to update place ${place.id}:`, updateError);
        } else {
          console.log(`[migrate-place-images] Updated place ${place.id} with ${migratedCount} new URLs`);
        }
      }

      results.push({
        placeId: place.id,
        placeName: place.name,
        originalCount: place.photos.length,
        migratedCount,
        newPhotoUrls
      });
    }

    const totalMigrated = results.reduce((sum, r) => sum + r.migratedCount, 0);
    console.log(`[migrate-place-images] Migration complete. Total images migrated: ${totalMigrated}`);

    return withCors(JSON.stringify({
      success: true,
      message: `Migration complete. ${totalMigrated} images migrated.`,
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
