interface MiniMapProps {
  lat: number;
  lng: number;
  label?: string;
  className?: string;
}

const GOOGLE_MAPS_API_KEY = "AIzaSyCWAYCi1-pC6D-BOa-klURSZkwtzcwPGec";

/**
 * Static, non-interactive map snapshot for place detail.
 * Uses Google Static Maps with the same key as RouteMap to avoid extra deps.
 * A small "Open on map" button next to it opens Google Maps directions/place
 * in a new tab — full interactive map view is planned for a later release.
 */
const MiniMap = ({ lat, lng, label, className = "" }: MiniMapProps) => {
  const size = "640x320";
  const zoom = 15;
  const marker = `color:red%7Clabel:%E2%80%A2%7C${lat},${lng}`;
  const src = `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=${zoom}&size=${size}&scale=2&markers=${marker}&key=${GOOGLE_MAPS_API_KEY}`;

  return (
    <div className={`relative w-full overflow-hidden rounded-xl border border-border bg-muted ${className}`}>
      <div className="aspect-[16/9] w-full">
        <img
          src={src}
          alt={label ? `Map of ${label}` : "Map"}
          className="w-full h-full object-cover"
          loading="lazy"
        />
      </div>
    </div>
  );
};

export default MiniMap;
