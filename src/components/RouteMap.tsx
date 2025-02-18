
import { useState, useCallback } from "react";
import { GoogleMap, LoadScript, Marker, DirectionsService, DirectionsRenderer } from "@react-google-maps/api";

const containerStyle = {
  width: '100%',
  height: '100%'
};

const center = {
  lat: 55.7558,
  lng: 37.6173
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

const RouteMap = ({ locations, selectedDay }: RouteMapProps) => {
  const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);

  const onLoad = useCallback((map: google.maps.Map) => {
    setMap(map);
  }, []);

  const onUnmount = useCallback(() => {
    setMap(null);
  }, []);

  const directionsCallback = useCallback(
    (result: google.maps.DirectionsResult | null, status: google.maps.DirectionsStatus) => {
      if (status === 'OK' && result) {
        setDirections(result);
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
        
        {locations.length >= 2 && (
          <DirectionsService
            options={{
              destination: locations[locations.length - 1],
              origin: locations[0],
              waypoints: locations.slice(1, -1).map(loc => ({
                location: { lat: loc.lat, lng: loc.lng },
                stopover: true
              })),
              travelMode: google.maps.TravelMode.WALKING
            }}
            callback={directionsCallback}
          />
        )}
        
        {directions && <DirectionsRenderer directions={directions} />}
      </GoogleMap>
    </LoadScript>
  );
};

export default RouteMap;
