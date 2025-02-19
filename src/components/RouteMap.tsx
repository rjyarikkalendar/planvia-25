
import { useState, useCallback, useEffect, useRef } from "react";
import { GoogleMap, LoadScript, Marker, Polyline } from "@react-google-maps/api";

const containerStyle = {
  width: '100%',
  height: '100%'
};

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
  const initialLoadRef = useRef(true);

  const centerMapOnLocations = useCallback(() => {
    if (map && locations.length > 0) {
      const bounds = new window.google.maps.LatLngBounds();
      locations.forEach((location) => {
        bounds.extend({ lat: location.lat, lng: location.lng });
      });
      map.fitBounds(bounds);

      const listener = google.maps.event.addListener(map, 'idle', () => {
        if (map.getZoom()! > 15) {
          map.setZoom(15);
        }
        google.maps.event.removeListener(listener);
      });
    }
  }, [map, locations]);

  // Эффект для загрузки всех маршрутов при первой загрузке
  useEffect(() => {
    if (!isLoaded || !initialLoadRef.current) return;

    const loadAllRoutes = async () => {
      const directionsService = new window.google.maps.DirectionsService();
      
      // Загрузка маршрутов для всех дней
      for (const [day, dayLocations] of Object.entries(allLocations)) {
        if (dayLocations.length >= 2) {
          const routesForDay: CachedRoute[] = [];

          for (let i = 0; i < dayLocations.length - 1; i++) {
            const request = {
              origin: { lat: dayLocations[i].lat, lng: dayLocations[i].lng },
              destination: { lat: dayLocations[i + 1].lat, lng: dayLocations[i + 1].lng },
              travelMode: google.maps.TravelMode.WALKING
            };

            try {
              const result = await new Promise<google.maps.DirectionsResult>((resolve, reject) => {
                directionsService.route(request, (result, status) => {
                  if (status === 'OK' && result) {
                    resolve(result);
                  } else {
                    reject(new Error(`Directions request failed: ${status}`));
                  }
                });
              });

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
              console.error('Error loading route:', error);
            }
          }

          if (routesForDay.length > 0) {
            cachedRoutesRef.current[Number(day)] = routesForDay;
          }
        }
      }

      if (onRouteUpdate && cachedRoutesRef.current[selectedDay]) {
        const routeInfo = cachedRoutesRef.current[selectedDay].map(route => ({
          distance: route.distance,
          duration: route.duration
        }));
        onRouteUpdate(routeInfo);
      }

      initialLoadRef.current = false;
      centerMapOnLocations();
    };

    loadAllRoutes();
  }, [isLoaded, allLocations, selectedDay, onRouteUpdate, centerMapOnLocations]);

  // Эффект для обновления отображения при смене дня
  useEffect(() => {
    if (!isLoaded || initialLoadRef.current) return;

    if (onRouteUpdate && cachedRoutesRef.current[selectedDay]) {
      const routeInfo = cachedRoutesRef.current[selectedDay].map(route => ({
        distance: route.distance,
        duration: route.duration
      }));
      onRouteUpdate(routeInfo);
    }

    centerMapOnLocations();
  }, [selectedDay, isLoaded, onRouteUpdate, centerMapOnLocations]);

  const onLoad = useCallback((map: google.maps.Map) => {
    setMap(map);
    setIsLoaded(true);
  }, []);

  const onUnmount = useCallback(() => {
    setMap(null);
    setIsLoaded(false);
  }, []);

  console.log('Cached routes:', cachedRoutesRef.current);
  console.log('Current day:', selectedDay);
  console.log('Current routes:', cachedRoutesRef.current[selectedDay]);

  return (
    <LoadScript googleMapsApiKey="AIzaSyCWAYCi1-pC6D-BOa-klURSZkwtzcwPGec">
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
          />
        ))}

        {cachedRoutesRef.current[selectedDay]?.map((route, index) => (
          <Polyline
            key={index}
            path={route.path}
            options={{
              strokeColor: '#FF7F51',
              strokeOpacity: 1.0,
              strokeWeight: 3
            }}
          />
        ))}
      </GoogleMap>
    </LoadScript>
  );
};

export default RouteMap;
