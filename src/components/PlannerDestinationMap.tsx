import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n";
import { useTheme } from 'next-themes';

export interface MapCity {
  id: number;
  name: string;
  localized_name: string;
  country_code: string;
  country_name: string;
  latitude: number;
  longitude: number;
}

const token = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;

export function PlannerDestinationMap({ onPick, selectedIds }: { onPick: (city: MapCity) => void; selectedIds: number[] }) {
  const { language } = useLanguage();
  const { resolvedTheme } = useTheme();
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markers = useRef<mapboxgl.Marker[]>([]);
  const [cities, setCities] = useState<MapCity[]>([]);
  const [error, setError] = useState(false);
  const [mapZoom, setMapZoom] = useState(1.6);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error: cityError } = await supabase.from("geo_cities")
        .select("id,name,country_code,multilingual,latitude,longitude,popularity_rank")
        .eq("is_popular", true).not("latitude", "is", null).not("longitude", "is", null)
        .order("popularity_rank", { ascending: true }).limit(250);
      if (cancelled) return;
      if (cityError) { setError(true); return; }
      const countryCodes = [...new Set((data || []).map(c => c.country_code))];
      const { data: countries } = await supabase.from("geo_countries").select("code,name,multilingual").in("code", countryCodes);
      if (cancelled) return;
      const names = new Map((countries || []).map(c => [c.code, c]));
      setCities((data || []).filter(c => c.latitude != null && c.longitude != null).map(c => {
        const country = names.get(c.country_code);
        const localized = c.multilingual as Record<string, string> | null;
        const countryLocalized = country?.multilingual as Record<string, string> | null;
        return { id: c.id, name: c.name, localized_name: localized?.[language] || localized?.en || c.name,
          country_code: c.country_code, country_name: countryLocalized?.[language] || countryLocalized?.en || country?.name || c.country_code,
          latitude: c.latitude as number, longitude: c.longitude as number };
      }));
    })();
    return () => { cancelled = true; };
  }, [language]);

  useEffect(() => {
    if (!container.current || !token) return;
    mapboxgl.accessToken = token;
    const map = new mapboxgl.Map({ container: container.current, style: resolvedTheme === 'dark' ? 'mapbox://styles/mapbox/dark-v11' : 'mapbox://styles/mapbox/streets-v12', center: [14, 25], zoom: 1.6 });
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right");
    map.on("zoomend", () => setMapZoom(map.getZoom()));
    mapRef.current = map;
    return () => { markers.current.forEach(m => m.remove()); markers.current = []; map.remove(); mapRef.current = null; };
  }, []);

  useEffect(() => {
    mapRef.current?.setStyle(resolvedTheme === 'dark' ? 'mapbox://styles/mapbox/dark-v11' : 'mapbox://styles/mapbox/streets-v12');
  }, [resolvedTheme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    markers.current.forEach(m => m.remove());
    // Keep the world view legible; reveal the full catalogue as visitors zoom in.
    const visibleCities = mapZoom < 2.8 ? cities.slice(0, 40) : cities;
    markers.current = visibleCities.map(city => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = `planner-map-marker${selectedIds.includes(city.id) ? " is-selected" : ""}`;
      el.setAttribute("aria-label", `${city.localized_name}, ${city.country_name}`);
      el.title = `${city.localized_name}, ${city.country_name}`;
      el.addEventListener("click", () => onPick(city));
      return new mapboxgl.Marker({ element: el }).setLngLat([city.longitude, city.latitude]).addTo(map);
    });
    return () => { markers.current.forEach(m => m.remove()); markers.current = []; };
  }, [cities, mapZoom, selectedIds, onPick]);

  if (!token || error) return <div className="flex h-80 items-center justify-center bg-muted text-muted-foreground text-sm">{language === "ru" ? "Карта сейчас недоступна — используйте поиск" : language === "es" ? "El mapa no está disponible — usa la búsqueda" : language === 'de' ? 'Karte nicht verfügbar – bitte die Suche verwenden' : "Map unavailable — use search instead"}</div>;
  return <div ref={container} role="region" aria-label={language === "ru" ? "Карта направлений" : language === "es" ? "Mapa de destinos" : language === 'de' ? 'Karte der Reiseziele' : "Destination map"} className="h-80 sm:h-[420px] w-full" />;
}