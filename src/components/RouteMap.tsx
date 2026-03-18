import { useState, useCallback, useEffect, useRef } from "react";
import { GoogleMap, useJsApiLoader, Marker, Polyline, Libraries } from "@react-google-maps/api";

const containerStyle = {
  width: '100%',
  height: '100%'
};

const mapOptions: google.maps.MapOptions = {
  zoomControl: true,
  mapTypeControl: false,
  streetViewControl: false,
  fullscreenControl: false,
  gestureHandling: 'greedy',
  draggable: true,
  scrollwheel: true,
  disableDoubleClickZoom: false,
  minZoom: 3,
  maxZoom: 20,
};

const libraries: Libraries = ['places'];

interface Location {
  lat: number;
  lng: number;
  title: string;
}

interface RouteMapProps {
  locations: Location[];
  selectedDay: number;
  allLocations: Record<number, Location[]>;
  onRouteUpdate?: (routes: Array<{distance: string; duration: string}>) => void;
}

interface CachedRoute {
  path: google.maps.LatLngLiteral[];
  distance: string;
  duration: string;
  segmentIndex: number; // which segment (0 = between place 0 and 1, etc.)
}

const RouteMap = ({ 
  locations, 
  selectedDay, 
  allLocations, 
  onRouteUpdate,
}: RouteMapProps) => {
  const { isLoaded: isApiLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: "AIzaSyCWAYCi1-pC6D-BOa-klURSZkwtzcwPGec",
    libraries
  });

  const [map, setMap] = useState<google.maps.Map | null>(null);
  const cachedRoutesRef = useRef<Record<number, CachedRoute[]>>({});
  const [routesLoaded, setRoutesLoaded] = useState(false);

  

  const centerMapOnLocations = useCallback(() => {
    if (map && locations.length > 0) {
      const bounds = new google.maps.LatLngBounds();
      
      locations.forEach((location) => {
        bounds.extend({ lat: location.lat, lng: location.lng });
      });

      map.fitBounds(bounds);

      const zoomListener = google.maps.event.addListener(map, 'idle', () => {
        if (map.getZoom()! > 16) {
          map.setZoom(16);
        }
        google.maps.event.removeListener(zoomListener);
      });
    }
  }, [map, locations]);

  const loadRouteForDay = useCallback(async (dayNumber: number, dayLocations: Location[]) => {
    if (dayLocations.length < 2 || !isApiLoaded) return;
    
    if (cachedRoutesRef.current[dayNumber]) {
      return cachedRoutesRef.current[dayNumber];
    }

    const directionsService = new google.maps.DirectionsService();
    const routesForDay: CachedRoute[] = [];

    for (let i = 0; i < dayLocations.length - 1; i++) {
      const request = {
        origin: { lat: dayLocations[i].lat, lng: dayLocations[i].lng },
        destination: { lat: dayLocations[i + 1].lat, lng: dayLocations[i + 1].lng },
        travelMode: google.maps.TravelMode.WALKING
      };

      try {
        const result = await directionsService.route(request);
        const path = result.routes[0].overview_path.map(point => ({
          lat: point.lat(),
          lng: point.lng()
        }));

        routesForDay.push({
          path,
          distance: result.routes[0].legs[0].distance?.text || '',
          duration: result.routes[0].legs[0].duration?.text || '',
          segmentIndex: i
        });
      } catch (error) {
        console.error(`Error loading route segment ${i} for day ${dayNumber}:`, error);
        // Push a placeholder so index alignment is preserved
        routesForDay.push({
          path: [
            { lat: dayLocations[i].lat, lng: dayLocations[i].lng },
            { lat: dayLocations[i + 1].lat, lng: dayLocations[i + 1].lng }
          ],
          distance: '',
          duration: '',
          segmentIndex: i
        });
      }
    }

    cachedRoutesRef.current[dayNumber] = routesForDay;
    return routesForDay;
  }, [isApiLoaded]);

  // Load selected day first, then remaining days in background
  useEffect(() => {
    if (!isApiLoaded || !allLocations || routesLoaded) return;

    const loadRoutes = async () => {
      // 1. Load selected day first
      if (allLocations[selectedDay]) {
        const routes = await loadRouteForDay(selectedDay, allLocations[selectedDay]);
        if (routes && onRouteUpdate) {
          onRouteUpdate(routes.map(r => ({ distance: r.distance, duration: r.duration })));
        }
        centerMapOnLocations();
      }

      // 2. Load remaining days in background
      const otherDays = Object.keys(allLocations).map(Number).filter(d => d !== selectedDay).sort((a, b) => a - b);
      for (const day of otherDays) {
        await loadRouteForDay(day, allLocations[day]);
      }

      setRoutesLoaded(true);
    };

    loadRoutes();
  }, [isApiLoaded, allLocations, selectedDay, onRouteUpdate, centerMapOnLocations, routesLoaded, loadRouteForDay]);

  useEffect(() => {
    const updateSelectedDayRoute = async () => {
      if (!isApiLoaded || !allLocations[selectedDay]) return;

      if (!cachedRoutesRef.current[selectedDay]) {
        const routes = await loadRouteForDay(selectedDay, allLocations[selectedDay]);
        if (routes && onRouteUpdate) {
          onRouteUpdate(routes.map(route => ({
            distance: route.distance,
            duration: route.duration
          })));
        }
      } else if (onRouteUpdate) {
        onRouteUpdate(cachedRoutesRef.current[selectedDay].map(route => ({
          distance: route.distance,
          duration: route.duration
        })));
      }

      centerMapOnLocations();
    };

    updateSelectedDayRoute();
  }, [selectedDay, isApiLoaded, allLocations, onRouteUpdate, centerMapOnLocations, loadRouteForDay]);

  const onLoad = useCallback((map: google.maps.Map) => {
    setMap(map);
  }, []);

  const onUnmount = useCallback(() => {
    setMap(null);
    setRoutesLoaded(false);
  }, []);

  if (!isApiLoaded) {
    return <div>Loading...</div>;
  }

  return (
    <GoogleMap
      mapContainerStyle={containerStyle}
      zoom={15}
      onLoad={onLoad}
      onUnmount={onUnmount}
      options={mapOptions}
    >
      {routesLoaded && Object.entries(cachedRoutesRef.current).map(([day, routes]) => (
        routes.map((route, routeIndex) => (
          <Polyline
            key={`${day}-${routeIndex}`}
            path={route.path}
            options={{
              strokeColor: '#FF7F51',
              strokeOpacity: Number(day) === selectedDay ? 1.0 : 0.3,
              strokeWeight: Number(day) === selectedDay ? 4 : 2,
              zIndex: Number(day) === selectedDay ? 2 : 1
            }}
          />
        ))
      ))}

      {locations.map((location, index) => (
        <Marker
          key={`${location.lat}-${location.lng}-${index}`}
          position={{ lat: location.lat, lng: location.lng }}
          label={{
            text: (index + 1).toString(),
            color: "white",
            fontSize: "14px",
            fontWeight: "bold"
          }}
          zIndex={3}
        />
      ))}
    </GoogleMap>
  );
};

export default RouteMap;
