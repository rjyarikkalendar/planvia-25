
import { useState, useCallback, useEffect } from "react";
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
}

interface RouteSegment {
  origin: Location;
  destination: Location;
  directions: google.maps.DirectionsResult | null;
}

interface MarkerPoint {
  position: google.maps.LatLng;
  label: string;
}

const RouteMap = ({ locations, selectedDay, onRouteUpdate }: RouteMapProps) => {
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [routeSegments, setRouteSegments] = useState<RouteSegment[]>([]);
  const [markerPoints, setMarkerPoints] = useState<MarkerPoint[]>([]);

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
      setMarkerPoints([]);
    }
  }, [locations]);

  useEffect(() => {
    if (map && locations.length > 0 && isLoaded) {
      try {
        const bounds = new window.google.maps.LatLngBounds();
        locations.forEach((location) => {
          bounds.extend({ lat: location.lat, lng: location.lng });
        });
        map.fitBounds(bounds);
        
        window.google.maps.event.addListenerOnce(map, 'idle', () => {
          if (map.getZoom()) {
            map.setZoom(map.getZoom()! - 0.5);
          }
        });
      } catch (error) {
        console.error('Error updating map bounds:', error);
      }
    }
  }, [map, locations, selectedDay, isLoaded]);

  const onLoad = useCallback((map: google.maps.Map) => {
    setMap(map);
    setIsLoaded(true);
  }, []);

  const onUnmount = useCallback(() => {
    setMap(null);
    setIsLoaded(false);
  }, []);

  const updateMarkerPoints = useCallback((result: google.maps.DirectionsResult, index: number) => {
    const leg = result.routes[0].legs[0];
    
    setMarkerPoints(prevPoints => {
      const newPoints = [...prevPoints];
      
      if (index === 0) {
        newPoints[0] = {
          position: leg.start_location,
          label: "1"
        };
      }
      
      newPoints[index + 1] = {
        position: leg.end_location,
        label: (index + 2).toString()
      };
      
      return newPoints;
    });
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

        // Обновляем точки маркеров
        updateMarkerPoints(result, segmentIndex);

        // Собираем информацию о всех маршрутах
        const routesInfo = routeSegments.map((segment, idx) => {
          if (segment.directions) {
            const leg = segment.directions.routes[0].legs[0];
            return {
              distance: leg.distance?.text || '',
              duration: leg.duration?.text || ''
            };
          }
          if (idx === segmentIndex && result) {
            const leg = result.routes[0].legs[0];
            return {
              distance: leg.distance?.text || '',
              duration: leg.duration?.text || ''
            };
          }
          return null;
        }).filter(Boolean);

        // Отправляем обновленную информацию о маршрутах
        if (onRouteUpdate && routesInfo.length === routeSegments.length) {
          onRouteUpdate(routesInfo as Array<{distance: string; duration: string}>);
        }
      }
    },
    [routeSegments, updateMarkerPoints, onRouteUpdate]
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
        {markerPoints.length > 0 && markerPoints.map((point, index) => (
          point && point.position && (
            <Marker
              key={`marker-${index}`}
              position={point.position}
              label={point.label}
            />
          )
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
