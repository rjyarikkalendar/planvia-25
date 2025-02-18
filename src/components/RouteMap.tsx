
import { useState, useCallback, useEffect } from "react";
import { GoogleMap, LoadScript, Marker, DirectionsService, DirectionsRenderer } from "@react-google-maps/api";

const containerStyle = {
  width: '100%',
  height: '100%'
};

// Центр Барселоны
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
}

interface RouteSegment {
  origin: Location;
  destination: Location;
  directions: google.maps.DirectionsResult | null;
}

const RouteMap = ({ locations, selectedDay }: RouteMapProps) => {
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [routeSegments, setRouteSegments] = useState<RouteSegment[]>([]);

  // Создаем пары точек для маршрутов
  useEffect(() => {
    if (locations.length >= 2) {
      const segments: RouteSegment[] = [];
      for (let i = 0; i < locations.length - 1; i++) {
        segments.push({
          origin: locations[i],
          destination: locations[i + 1],
          directions: null
        });
      }
      setRouteSegments(segments);
    }
  }, [locations]);

  const onLoad = useCallback((map: google.maps.Map) => {
    setMap(map);
    setIsLoaded(true);

    // Устанавливаем границы карты, чтобы вместить все маркеры
    if (locations.length > 0) {
      const bounds = new google.maps.LatLngBounds();
      locations.forEach((location) => {
        bounds.extend({ lat: location.lat, lng: location.lng });
      });
      map.fitBounds(bounds);
    }
  }, [locations]);

  const onUnmount = useCallback(() => {
    setMap(null);
    setIsLoaded(false);
  }, []);

  const directionsCallback = useCallback(
    (result: google.maps.DirectionsResult | null, status: google.maps.DirectionsStatus, segmentIndex: number) => {
      if (status === 'OK' && result) {
        setRouteSegments(prevSegments => {
          const newSegments = [...prevSegments];
          newSegments[segmentIndex] = {
            ...newSegments[segmentIndex],
            directions: result
          };
          return newSegments;
        });
      }
    },
    []
  );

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
        }}
      >
        {locations.map((location, index) => (
          <Marker
            key={index}
            position={{ lat: location.lat, lng: location.lng }}
            label={(index + 1).toString()}
          />
        ))}
        
        {isLoaded && routeSegments.map((segment, index) => (
          <DirectionsService
            key={`directions-service-${index}`}
            options={{
              destination: { 
                lat: segment.destination.lat, 
                lng: segment.destination.lng 
              },
              origin: { 
                lat: segment.origin.lat, 
                lng: segment.origin.lng 
              },
              travelMode: google.maps.TravelMode.WALKING
            }}
            callback={(result, status) => directionsCallback(result, status, index)}
          />
        ))}
        
        {routeSegments.map((segment, index) => 
          segment.directions && (
            <DirectionsRenderer
              key={`directions-renderer-${index}`}
              directions={segment.directions}
              options={{
                suppressMarkers: true,
                preserveViewport: true
              }}
            />
          )
        )}
      </GoogleMap>
    </LoadScript>
  );
};

export default RouteMap;
