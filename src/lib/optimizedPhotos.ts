import photo0 from "@/assets/optimized/photo-1.jpg.asset.json";
import photo1 from "@/assets/optimized/photo-3.jpg.asset.json";
import photo2 from "@/assets/optimized/photo-4.jpg.asset.json";
import photo3 from "@/assets/optimized/photo-6.jpg.asset.json";
import photo4 from "@/assets/optimized/photo-7.jpg.asset.json";
import photo5 from "@/assets/optimized/photo-9.jpg.asset.json";
import photo6 from "@/assets/optimized/photo-10.jpg.asset.json";
import photo7 from "@/assets/optimized/photo-11.jpg.asset.json";
import photo8 from "@/assets/optimized/photo-13.jpg.asset.json";
import catalogVerification from '@/assets/optimized/catalog-verification.json';

// Exact source URL matching prevents stale derivatives from replacing updated photos.
const optimizedPhotos: Record<string, string> = {
  "https://nuhiqahpbaqblcraazwn.supabase.co/storage/v1/object/public/images/places/548866f6-1973-45d1-ba9b-6bfaf279fd56/1.jpg": photo0.url,
  "https://nuhiqahpbaqblcraazwn.supabase.co/storage/v1/object/public/images/places/0ae6cd48-e613-45d5-abe3-00f3b9b057a9/1.jpg": photo1.url,
  "https://nuhiqahpbaqblcraazwn.supabase.co/storage/v1/object/public/images/trip_plans/3fa407a2-33cd-4469-9267-633567a0f32a/1.jpg": photo2.url,
  "https://nuhiqahpbaqblcraazwn.supabase.co/storage/v1/object/public/images/places/64dbc707-6bc7-4333-a753-2910b8d6b51a/1.jpg": photo3.url,
  "https://nuhiqahpbaqblcraazwn.supabase.co/storage/v1/object/public/images/places/114fe34f-8ae5-405d-91f2-24ebcef3f370/1.jpg": photo4.url,
  "https://nuhiqahpbaqblcraazwn.supabase.co/storage/v1/object/public/images/tokyo-banner.jpg": photo5.url,
  "https://nuhiqahpbaqblcraazwn.supabase.co/storage/v1/object/public/images/rome-banner.jpg": photo6.url,
  "https://nuhiqahpbaqblcraazwn.supabase.co/storage/v1/object/public/images/paris-banner.jpg": photo7.url,
  "https://yourplanvia.com/__l5e/assets-v1/b24da7c7-e52c-4706-85bf-ce982697fe85/tp-hotels.jpg": photo8.url,
};

/** Losslessly optimized copies; unknown or updated originals pass through unchanged. */
export function getOptimizedPhoto(source: string): string {
  return optimizedPhotos[source] ?? catalogPhotos[source] ?? source;
}

const catalogPhotos: Record<string, string> = Object.fromEntries(catalogVerification.images.map(photo => [photo.source, photo.url]));
