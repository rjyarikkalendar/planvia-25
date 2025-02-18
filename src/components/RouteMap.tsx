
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
  const [currentSegmentIndex, setCurrentSegmentIndex] = useState(0);
  const [routePoints, setRoutePoints] = useState<google.maps.LatLng[]>([]);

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
      setCurrentSegmentIndex(0);
      setRoutePoints([]); // Очищаем точки при изменении локаций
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
    (result: google.maps.DirectionsResult | null, status: google.maps.DirectionsStatus) => {
      if (status === 'OK' && result) {
        setRouteSegments(prevSegments => {
          const newSegments = [...prevSegments];
          newSegments[currentSegmentIndex] = {
            ...newSegments[currentSegmentIndex],
            directions: result
          };
          return newSegments;
        });

        // Получаем точки маршрута для маркеров
        if (result.routes[0]?.legs[0]) {
          const legs = result.routes[0].legs;
          const points = [];
          
          // Добавляем только начальную и конечную точку каждого сегмента
          if (currentSegmentIndex === 0) {
            points.push(legs[0].start_location);
          }
          points.push(legs[0].end_location);
          
          setRoutePoints(prevPoints => {
            const updatedPoints = [...prevPoints];
            // Обновляем только точки для текущего сегмента
            if (currentSegmentIndex === 0) {
              updatedPoints[0] = points[0];
            }
            updatedPoints[currentSegmentIndex + 1] = points[points.length - 1];
            return updatedPoints;
          });
        }

        // Переходим к следующему сегменту
        if (currentSegmentIndex < routeSegments.length - 1) {
          setCurrentSegmentIndex(prev => prev + 1);
        }
      }
    },
    [currentSegmentIndex]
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
        {routePoints.map((point, index) => (
          <Marker
            key={index}
            position={point}
            label={(index + 1).toString()}
          />
        ))}
        
        {isLoaded && routeSegments[currentSegmentIndex] && (
          <DirectionsService
            options={{
              destination: { 
                lat: routeSegments[currentSegmentIndex].destination.lat, 
                lng: routeSegments[currentSegmentIndex].destination.lng 
              },
              origin: { 
                lat: routeSegments[currentSegmentIndex].origin.lat, 
                lng: routeSegments[currentSegmentIndex].origin.lng 
              },
              travelMode: google.maps.TravelMode.WALKING
            }}
            callback={directionsCallback}
          />
        )}
        
        {routeSegments.map((segment, index) => 
          segment.directions && (
            <DirectionsRenderer
              key={index}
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
