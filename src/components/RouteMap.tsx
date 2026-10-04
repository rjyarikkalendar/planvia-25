import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import { supabase } from "@/integrations/supabase/client";
import { useTheme } from 'next-themes';

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string;
mapboxgl.accessToken = MAPBOX_TOKEN;

interface Location {
  lat: number;
  lng: number;
  title: string;
}

interface RouteMapProps {
  locations: Location[];
  selectedDay: number;
  allLocations: Record<number, Location[]>;
  onRouteUpdate?: (routes: Array<{ distance: string; duration: string }>) => void;
}

interface RouteSegment {
  coordinates: [number, number][]; // [lng, lat][]
  distance: string;
  duration: string;
}

const PRIMARY_COLOR = "#FF7F51";

function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters)} m`;
}

function formatDuration(seconds: number): string {
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

// Straight-line fallback if Directions fails.
function straightSegment(a: Location, b: Location): RouteSegment {
  const R = 6371000;
  const toRad = (v: number) => (v * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  const meters = 2 * R * Math.asin(Math.sqrt(s));
  return {
    coordinates: [
      [a.lng, a.lat],
      [b.lng, b.lat],
    ],
    distance: formatDistance(meters),
    duration: formatDuration(meters / 1.4 /* ~1.4 m/s walking */),
  };
}

// Fetch a full day's walking segments through the cached edge function.
// Falls back to straight lines for any segment the backend couldn't resolve.
async function fetchWalkingSegments(dayLocs: Location[]): Promise<RouteSegment[]> {
  const segments = [] as Array<{ from: { lat: number; lng: number }; to: { lat: number; lng: number } }>;
  for (let i = 0; i < dayLocs.length - 1; i++) {
    segments.push({
      from: { lat: dayLocs[i].lat, lng: dayLocs[i].lng },
      to: { lat: dayLocs[i + 1].lat, lng: dayLocs[i + 1].lng },
    });
  }
  try {
    const { data, error } = await supabase.functions.invoke("mapbox-directions", {
      body: { profile: "walking", segments },
    });
    if (error) throw error;
    const out: RouteSegment[] = [];
    (data?.segments || []).forEach((seg: any, i: number) => {
      if (seg && Array.isArray(seg.coordinates) && seg.coordinates.length) {
        out.push({
          coordinates: seg.coordinates,
          distance: formatDistance(seg.distance_meters),
          duration: formatDuration(seg.duration_seconds),
        });
      } else {
        out.push(straightSegment(dayLocs[i], dayLocs[i + 1]));
      }
    });
    return out;
  } catch (err) {
    console.warn("[RouteMap] mapbox-directions failed, using straight lines:", err);
    return segments.map((_, i) => straightSegment(dayLocs[i], dayLocs[i + 1]));
  }
}

const RouteMap = ({ locations, selectedDay, allLocations, onRouteUpdate }: RouteMapProps) => {
  const { resolvedTheme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const markersRef = useRef<mapboxgl.Marker[]>([]);
  const cachedRoutesRef = useRef<Record<number, RouteSegment[]>>({});
  const [mapReady, setMapReady] = useState(false);
  const [tick, setTick] = useState(0); // force re-render after routes load

  const dayKeys = useMemo(
    () =>
      Object.keys(allLocations)
        .map(Number)
        .sort((a, b) => a - b),
    [allLocations],
  );

  // Init map once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new mapboxgl.Map({
      container: containerRef.current,
      style: resolvedTheme === 'dark' ? 'mapbox://styles/mapbox/dark-v11' : 'mapbox://styles/mapbox/streets-v12',
      center: [0, 20],
      zoom: 2,
      attributionControl: true,
    });
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), "top-right");
    map.on("load", () => setMapReady(true));
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, []);

  const appliedStyleRef = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const nextStyle = resolvedTheme === 'dark' ? 'mapbox://styles/mapbox/dark-v11' : 'mapbox://styles/mapbox/streets-v12';
    if (appliedStyleRef.current === null) {
      // First run: map was created with this style already.
      appliedStyleRef.current = nextStyle;
      return;
    }
    if (appliedStyleRef.current === nextStyle) return;
    appliedStyleRef.current = nextStyle;
    map.setStyle(nextStyle);
  }, [resolvedTheme]);

  // Fit bounds to current day's locations.
  const fitToLocations = useCallback(() => {
    const map = mapRef.current;
    if (!map || locations.length === 0) return;
    const bounds = new mapboxgl.LngLatBounds();
    locations.forEach((l) => bounds.extend([l.lng, l.lat]));
    map.fitBounds(bounds, { padding: 60, maxZoom: 16, duration: 600 });
  }, [locations]);

  // Load routes for a single day.
  const loadDay = useCallback(async (day: number, dayLocs: Location[]) => {
    if (cachedRoutesRef.current[day] || dayLocs.length < 2) return cachedRoutesRef.current[day];
    const segments = await fetchWalkingSegments(dayLocs);
    cachedRoutesRef.current[day] = segments;
    return segments;
  }, []);

  // Load selected day first, then other days in background.
  useEffect(() => {
    if (!mapReady) return;
    let cancelled = false;
    (async () => {
      if (allLocations[selectedDay]) {
        const segs = await loadDay(selectedDay, allLocations[selectedDay]);
        if (cancelled) return;
        if (segs && onRouteUpdate) {
          onRouteUpdate(segs.map((s) => ({ distance: s.distance, duration: s.duration })));
        }
        setTick((t) => t + 1);
        fitToLocations();
      }
      for (const d of dayKeys) {
        if (d === selectedDay) continue;
        if (cancelled) return;
        await loadDay(d, allLocations[d]);
        if (!cancelled) setTick((t) => t + 1);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mapReady, selectedDay, allLocations, dayKeys, loadDay, onRouteUpdate, fitToLocations]);

  // Emit cached route info when selected day changes.
  useEffect(() => {
    const segs = cachedRoutesRef.current[selectedDay];
    if (segs && onRouteUpdate) {
      onRouteUpdate(segs.map((s) => ({ distance: s.distance, duration: s.duration })));
    }
    fitToLocations();
  }, [selectedDay, fitToLocations, onRouteUpdate, tick]);

  // Render polylines as sources/layers.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const applyLayers = () => {
      // Remove any stale route layers/sources.
      const style = map.getStyle();
      style?.layers?.forEach((l) => {
        if (l.id.startsWith("route-layer-")) map.removeLayer(l.id);
      });
      Object.keys(style?.sources || {}).forEach((sid) => {
        if (sid.startsWith("route-src-")) map.removeSource(sid);
      });

      Object.entries(cachedRoutesRef.current).forEach(([dayStr, segs]) => {
        const day = Number(dayStr);
        const isSelected = day === selectedDay;
        segs.forEach((seg, idx) => {
          const srcId = `route-src-${day}-${idx}`;
          const layerId = `route-layer-${day}-${idx}`;
          map.addSource(srcId, {
            type: "geojson",
            data: {
              type: "Feature",
              properties: {},
              geometry: { type: "LineString", coordinates: seg.coordinates },
            },
          });
          map.addLayer({
            id: layerId,
            type: "line",
            source: srcId,
            layout: { "line-join": "round", "line-cap": "round" },
            paint: {
              "line-color": PRIMARY_COLOR,
              "line-width": isSelected ? 4 : 2,
              "line-opacity": isSelected ? 1.0 : 0.3,
            },
          });
        });
      });
    };

    const onStyleLoad = () => applyLayers();
    map.on('style.load', onStyleLoad);
    if (map.isStyleLoaded()) applyLayers();
    return () => { map.off('style.load', onStyleLoad); };
  }, [mapReady, selectedDay, tick]);

  // Render numbered markers for the selected day.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    locations.forEach((loc, i) => {
      const el = document.createElement("div");
      el.style.cssText = `
        width: 32px; height: 32px; border-radius: 50%;
        background: ${PRIMARY_COLOR}; color: white;
        display: flex; align-items: center; justify-content: center;
        font-weight: 700; font-size: 14px;
        box-shadow: 0 2px 6px rgba(0,0,0,0.25);
        border: 2px solid white; cursor: pointer;
      `;
      el.textContent = String(i + 1);
      const marker = new mapboxgl.Marker({ element: el })
        .setLngLat([loc.lng, loc.lat])
        .setPopup(new mapboxgl.Popup({ offset: 16 }).setText(loc.title))
        .addTo(map);
      markersRef.current.push(marker);
    });
  }, [locations, mapReady]);

  if (!MAPBOX_TOKEN) {
    return (
      <div className="w-full h-full flex items-center justify-center text-sm text-muted-foreground">
        Mapbox token missing
      </div>
    );
  }

  return <div ref={containerRef} className="w-full h-full" />;
};

export default RouteMap;
