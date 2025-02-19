
import { useState, useCallback, useEffect, useRef } from "react";
import { GoogleMap, LoadScript, Marker, Polyline, Libraries } from "@react-google-maps/api";

const containerStyle = {
  width: '100%',
  height: '100%'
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
}

const RouteMap = ({ locations, selectedDay, allLocations, onRouteUpdate }: RouteMapProps) => {
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const cachedRoutesRef = useRef<Record<number, CachedRoute[]>>({});
  const [routesLoaded, setRoutesLoaded] = useState(false);

  const centerMapOnLocations = useCallback(() => {
    if (map && locations.length > 0) {
      const bounds = new window.google.maps.LatLngBounds();
      
      locations.forEach((location) => {
        bounds.extend({ lat: location.lat, lng: location.lng });
      });

      map.fitBounds(bounds);

      const zoomListener = window.google.maps.event.addListener(map, 'idle', () => {
        if (map.getZoom()! > 16) {
          map.setZoom(16);
        }
        window.google.maps.event.removeListener(zoomListener);
      });
    }
  }, [map, locations]);

  useEffect(() => {
    if (!isLoaded || !allLocations || routesLoaded) return;

    const loadRouteForDay = async (dayNumber: number, dayLocations: Location[]) => {
      if (dayLocations.length < 2) return;
      
      if (cachedRoutesRef.current[dayNumber]) {
        return;
      }

      const directionsService = new window.google.maps.DirectionsService();
      const routesForDay: CachedRoute[] = [];

      for (let i = 0; i < dayLocations.length - 1; i++) {
        const request = {
          origin: { lat: dayLocations[i].lat, lng: dayLocations[i].lng },
          destination: { lat: dayLocations[i + 1].lat, lng: dayLocations[i + 1].lng },
          travelMode: window.google.maps.TravelMode.WALKING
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
            duration: result.routes[0].legs[0].duration?.text || ''
          });
        } catch (error) {
          console.error(`Error loading route for day ${dayNumber}:`, error);
        }
      }

      if (routesForDay.length > 0) {
        cachedRoutesRef.current[dayNumber] = routesForDay;
      }
    };

    const loadAllRoutes = async () => {
      const days = Object.keys(allLocations).map(Number);
      
      // Загружаем маршруты последовательно, чтобы избежать проблем с параллельными запросами
      for (const day of days) {
        await loadRouteForDay(day, allLocations[day]);
      }

      setRoutesLoaded(true);

      if (onRouteUpdate && cachedRoutesRef.current[selectedDay]) {
        onRouteUpdate(cachedRoutesRef.current[selectedDay].map(route => ({
          distance: route.distance,
          duration: route.duration
        })));
      }

      centerMapOnLocations();
    };

    loadAllRoutes();
  }, [isLoaded, allLocations, selectedDay, onRouteUpdate, centerMapOnLocations, routesLoaded]);

  useEffect(() => {
    if (onRouteUpdate && cachedRoutesRef.current[selectedDay]) {
      onRouteUpdate(cachedRoutesRef.current[selectedDay].map(route => ({
        distance: route.distance,
        duration: route.duration
      })));
    }
    centerMapOnLocations();
  }, [selectedDay, onRouteUpdate, centerMapOnLocations]);

  const onLoad = useCallback((map: google.maps.Map) => {
    setMap(map);
    setIsLoaded(true);
  }, []);

  const onUnmount = useCallback(() => {
    setMap(null);
    setIsLoaded(false);
    setRoutesLoaded(false);
  }, []);

  return (
    <LoadScript 
      googleMapsApiKey="AIzaSyCWAYCi1-pC6D-BOa-klURSZkwtzcwPGec"
      libraries={libraries}
    >
      <GoogleMap
        mapContainerStyle={containerStyle}
        zoom={15}
        onLoad={onLoad}
        onUnmount={onUnmount}
        options={{
          zoomControl: true,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          gestureHandling: 'greedy',
          minZoom: 3,
          maxZoom: 20,
        }}
      >
        {/* Сначала отрисовываем все маршруты */}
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

        {/* Затем отрисовываем маркеры поверх маршрутов */}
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
    </LoadScript>
  );
};

export default RouteMap;
