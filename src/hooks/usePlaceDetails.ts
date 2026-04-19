import { useQuery } from "@tanstack/react-query";
import { useLanguage } from "@/i18n";

export interface PlaceDetail {
  id: string;
  name: string;
  description: string | null;
  address: string | null;
  phone: string | null;
  website: string | null;
  photos: string[];
  rating: number | null;
  types: string[];
  latitude: number | null;
  longitude: number | null;
  google_place_id: string | null;
}

const SUPABASE_URL = "https://nuhiqahpbaqblcraazwn.supabase.co";
const ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA";

export const usePlaceDetails = (placeId: string | null) => {
  const { language } = useLanguage();

  return useQuery({
    queryKey: ["placeDetails", placeId, language],
    enabled: !!placeId,
    staleTime: 1000 * 60 * 10,
    queryFn: async (): Promise<PlaceDetail> => {
      const url = `${SUPABASE_URL}/functions/v1/get-place-details?id=${encodeURIComponent(
        placeId!,
      )}&lang=${encodeURIComponent(language || "en")}`;
      const res = await fetch(url, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${ANON_KEY}`,
          apikey: ANON_KEY,
          Accept: "application/json",
        },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `HTTP ${res.status}`);
      }
      return res.json();
    },
  });
};
