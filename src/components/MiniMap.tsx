interface MiniMapProps {
  lat: number;
  lng: number;
  label?: string;
  className?: string;
}

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string;
// Streets style for a clean, familiar look; can switch to `light-v11` for a
// more minimal aesthetic later.
const STYLE = "mapbox/streets-v12";

/**
 * Static, non-interactive map snapshot for place detail via Mapbox Static
 * Images API. Same public props as before — drop-in replacement.
 */
const MiniMap = ({ lat, lng, label, className = "" }: MiniMapProps) => {
  const zoom = 15;
  // Red pin marker at the location.
  const marker = `pin-s+ff5040(${lng},${lat})`;
  const size = "640x320@2x";
  const src = `https://api.mapbox.com/styles/v1/${STYLE}/static/${marker}/${lng},${lat},${zoom},0/${size}?access_token=${MAPBOX_TOKEN}`;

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
