
import { useState, useCallback, useEffect, useRef } from "react";
import { GoogleMap, LoadScript, Marker, DirectionsRenderer } from "@react-google-maps/api";

const containerStyle = {
  width: '100%',
  height: '100%'
};

const center = {
  lat: 41.3851,
  lng: 2.1734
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
  const prevLocationsRef = useRef<Location[]>([]);
  const initialLoadRef = useRef(true);

  const centerMapOnLocations = useCallback(() => {
    if (map && locations.length > 0) {
      const bounds = new window.google.maps.LatLngBounds();
      locations.forEach((location) => {
        bounds.extend({ lat: location.lat, lng: location.lng });
      });
      map.fitBounds(bounds);

      // Устанавливаем зум после центрирования
      const listener = google.maps.event.addListener(map, 'idle', () => {
        if (map.getZoom()! > 13) {
          map.setZoom(13);
        }
        google.maps.event.removeListener(listener);
      });
    }
  }, [map, locations]);

  // Эффект для начальной загрузки
  useEffect(() => {
    if (isLoaded && initialLoadRef.current && locations.length > 0) {
      centerMapOnLocations();
      initialLoadRef.current = false;
    }
  }, [isLoaded, locations, centerMapOnLocations]);

  // Эффект для обновления маршрутов и маркеров
  useEffect(() => {
    if (!isLoaded || JSON.stringify(locations) === JSON.stringify(prevLocationsRef.current)) {
      return;
    }

    prevLocationsRef.current = locations;

    if (locations.length >= 2) {
      const directionsService = new window.google.maps.DirectionsService();
      const routePromises = [];

      for (let i = 0; i < locations.length - 1; i++) {
        const request = {
          origin: { lat: locations[i].lat, lng: locations[i].lng },
          destination: { lat: locations[i + 1].lat, lng: locations[i + 1].lng },
          travelMode: google.maps.TravelMode.WALKING
        };

        routePromises.push(
          new Promise((resolve) => {
            directionsService.route(request, (result, status) => {
              if (status === 'OK' && result) {
                resolve(result);
              } else {
                console.error('Directions request failed:', status);
                resolve(null);
              }
            });
          })
        );
      }

      Promise.all(routePromises).then((results) => {
        const validResults = results.filter(Boolean) as google.maps.DirectionsResult[];
        setDirections(validResults);

        // Обновляем маркеры
        const positions = locations.map(location => 
          new google.maps.LatLng(location.lat, location.lng)
        );
        setMarkerPositions(positions);

        if (onRouteUpdate) {
          const routeInfo = validResults.map(result => ({
            distance: result.routes[0].legs[0].distance?.text || '',
            duration: result.routes[0].legs[0].duration?.text || ''
          }));
          onRouteUpdate(routeInfo);
        }

        // Центрируем карту при смене дня
        centerMapOnLocations();
      });
    } else if (locations.length === 1) {
      // Если только одна локация, показываем только маркер
      setDirections([]);
      setMarkerPositions([new google.maps.LatLng(locations[0].lat, locations[0].lng)]);
      centerMapOnLocations();
    } else {
      // Если нет локаций, очищаем карту
      setDirections([]);
      setMarkerPositions([]);
    }
  }, [locations, isLoaded, onRouteUpdate, centerMapOnLocations]);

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
        center={center}
        zoom={13}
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
