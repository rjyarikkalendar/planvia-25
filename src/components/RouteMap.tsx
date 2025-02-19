
import { useState, useCallback, useEffect, useRef } from "react";
import { GoogleMap, LoadScript, Marker, DirectionsRenderer } from "@react-google-maps/api";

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
  onRouteUpdate?: (routes: Array<{distance: string; duration: string}>) => void;
}

const RouteMap = ({ locations, selectedDay, onRouteUpdate }: RouteMapProps) => {
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [directions, setDirections] = useState<google.maps.DirectionsResult[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [markerPositions, setMarkerPositions] = useState<google.maps.LatLng[]>([]);
  const cachedDirectionsRef = useRef<Record<number, google.maps.DirectionsResult[]>>({});
  const initialLoadRef = useRef(true);
  const userInteractedRef = useRef(false);

  const centerMapOnLocations = useCallback(() => {
    if (map && locations.length > 0 && !userInteractedRef.current) {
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

  // Отслеживание взаимодействия пользователя с картой
  useEffect(() => {
    if (map) {
      const handlers = ['dragstart', 'zoom_changed'].map(eventName => 
        google.maps.event.addListener(map, eventName, () => {
          userInteractedRef.current = true;
        })
      );

      return () => {
        handlers.forEach(handler => google.maps.event.removeListener(handler));
      };
    }
  }, [map]);

  // Эффект для загрузки всех маршрутов при первой загрузке
  useEffect(() => {
    if (!isLoaded || !initialLoadRef.current) return;

    const loadAllRoutes = async () => {
      const directionsService = new window.google.maps.DirectionsService();
      const days = [1, 2]; // Фиксированные дни для загрузки

      for (const day of days) {
        const dayLocations = locations.filter((_, index) => index < 2); // Временно используем текущие локации
        if (dayLocations.length >= 2) {
          const request = {
            origin: { lat: dayLocations[0].lat, lng: dayLocations[0].lng },
            destination: { lat: dayLocations[1].lat, lng: dayLocations[1].lng },
            travelMode: google.maps.TravelMode.WALKING
          };

          try {
            const result = await new Promise<google.maps.DirectionsResult | null>((resolve) => {
              directionsService.route(request, (result, status) => {
                if (status === 'OK' && result) {
                  resolve(result);
                } else {
                  console.error('Directions request failed:', status);
                  resolve(null);
                }
              });
            });

            if (result) {
              cachedDirectionsRef.current[day] = [result];
            }
          } catch (error) {
            console.error('Error loading route:', error);
          }
        }
      }

      // Устанавливаем начальные маршруты и маркеры
      const currentDayDirections = cachedDirectionsRef.current[selectedDay] || [];
      setDirections(currentDayDirections);
      
      const positions = locations.map(location => 
        new google.maps.LatLng(location.lat, location.lng)
      );
      setMarkerPositions(positions);

      if (onRouteUpdate && currentDayDirections.length > 0) {
        const routeInfo = currentDayDirections.map(result => ({
          distance: result.routes[0].legs[0].distance?.text || '',
          duration: result.routes[0].legs[0].duration?.text || ''
        }));
        onRouteUpdate(routeInfo);
      }

      initialLoadRef.current = false;
      centerMapOnLocations();
    };

    loadAllRoutes();
  }, [isLoaded, locations, selectedDay, onRouteUpdate, centerMapOnLocations]);

  // Эффект для обновления отображения при смене дня
  useEffect(() => {
    if (!isLoaded || initialLoadRef.current) return;

    const currentDayDirections = cachedDirectionsRef.current[selectedDay] || [];
    setDirections(currentDayDirections);

    const positions = locations.map(location => 
      new google.maps.LatLng(location.lat, location.lng)
    );
    setMarkerPositions(positions);

    if (onRouteUpdate && currentDayDirections.length > 0) {
      const routeInfo = currentDayDirections.map(result => ({
        distance: result.routes[0].legs[0].distance?.text || '',
        duration: result.routes[0].legs[0].duration?.text || ''
      }));
      onRouteUpdate(routeInfo);
    }

    userInteractedRef.current = false;
    centerMapOnLocations();
  }, [selectedDay, locations, isLoaded, onRouteUpdate, centerMapOnLocations]);

  const onLoad = useCallback((map: google.maps.Map) => {
    setMap(map);
    setIsLoaded(true);
  }, []);

  const onUnmount = useCallback(() => {
    setMap(null);
    setIsLoaded(false);
  }, []);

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
        {markerPositions.map((position, index) => (
          <Marker
            key={`${position.lat()}-${position.lng()}-${index}`}
            position={position}
            label={{
              text: (index + 1).toString(),
              color: "white",
              fontSize: "14px",
              fontWeight: "bold"
            }}
          />
        ))}

        {directions.map((direction, index) => (
          <DirectionsRenderer
            key={index}
            directions={direction}
            options={{
              suppressMarkers: true,
              preserveViewport: true
            }}
          />
        ))}
      </GoogleMap>
    </LoadScript>
  );
};

export default RouteMap;
