
import { useState, useCallback, useEffect, useRef } from "react";
import { GoogleMap, LoadScript, Marker, DirectionsService, DirectionsRenderer } from "@react-google-maps/api";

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
  travelMode: "DRIVING" | "BICYCLING" | "WALKING";
}

const RouteMap = ({ locations, selectedDay, onRouteUpdate, travelMode }: RouteMapProps) => {
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [directions, setDirections] = useState<google.maps.DirectionsResult[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [markerPositions, setMarkerPositions] = useState<google.maps.LatLng[]>([]);
  const prevDayRef = useRef(selectedDay);
  const initialLoadRef = useRef(true);

  // Функция для центрирования карты на текущих локациях
  const centerMapOnLocations = useCallback(() => {
    if (map && locations.length > 0) {
      const bounds = new window.google.maps.LatLngBounds();
      locations.forEach((location) => {
        bounds.extend({ lat: location.lat, lng: location.lng });
      });
      map.fitBounds(bounds);
    }
  }, [map, locations]);

  // Эффект для отслеживания изменения дня и начальной загрузки
  useEffect(() => {
    if (isLoaded && (prevDayRef.current !== selectedDay || initialLoadRef.current)) {
      centerMapOnLocations();
      initialLoadRef.current = false;
    }
    prevDayRef.current = selectedDay;
  }, [selectedDay, isLoaded, centerMapOnLocations]);

  useEffect(() => {
    if (isLoaded && locations.length >= 2) {
      const directionsService = new window.google.maps.DirectionsService();
      const routePromises = [];

      for (let i = 0; i < locations.length - 1; i++) {
        const request = {
          origin: { lat: locations[i].lat, lng: locations[i].lng },
          destination: { lat: locations[i + 1].lat, lng: locations[i + 1].lng },
          travelMode: travelMode as google.maps.TravelMode
        };

        routePromises.push(
          new Promise((resolve) => {
            directionsService.route(request, (result, status) => {
              if (status === 'OK' && result) {
                resolve(result);
              } else {
                resolve(null);
              }
            });
          })
        );
      }

      Promise.all(routePromises).then((results) => {
        const validResults = results.filter(Boolean) as google.maps.DirectionsResult[];
        setDirections(validResults);

        const positions: google.maps.LatLng[] = [];
        validResults.forEach((result, index) => {
          const path = result.routes[0].overview_path;
          if (index === 0) {
            positions.push(path[0]);
          }
          positions.push(path[path.length - 1]);
        });
        setMarkerPositions(positions);

        if (onRouteUpdate) {
          const routeInfo = validResults.map(result => ({
            distance: result.routes[0].legs[0].distance?.text || '',
            duration: result.routes[0].legs[0].duration?.text || ''
          }));
          onRouteUpdate(routeInfo);
        }
      });
    }
  }, [locations, isLoaded, travelMode]);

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
            key={index}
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
