import { useState } from "react";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Drawer as DrawerPrimitiveRoot } from "vaul";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePlaceDetail } from "@/contexts/PlaceDetailContext";
import { usePlaceDetails } from "@/hooks/usePlaceDetails";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, ExternalLink, Globe, MapPin, Phone, Star, X } from "lucide-react";
import MiniMap from "./MiniMap";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/i18n";
import OptimizedImage from './OptimizedImage';

const Gallery = ({ photos, alt }: { photos: string[]; alt: string }) => {
  const [idx, setIdx] = useState(0);
  const { t } = useLanguage();
  if (!photos.length) {
    return (
      <div className="aspect-[4/3] w-full bg-muted flex items-center justify-center text-muted-foreground text-sm">
        {t('place.noPhotos')}
      </div>
    );
  }
  const prev = () => setIdx((i) => (i - 1 + photos.length) % photos.length);
  const next = () => setIdx((i) => (i + 1) % photos.length);
  return (
    <div className="relative w-full aspect-[4/3] bg-muted overflow-hidden">
      <OptimizedImage src={photos[idx]} alt={alt} loading="eager" className="w-full h-full object-cover" />
      {photos.length > 1 && (
        <>
          <button
            onClick={prev}
            aria-label={t('place.previousPhoto')}
            className="absolute left-2 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-background/80 backdrop-blur flex items-center justify-center hover:bg-background"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            onClick={next}
            aria-label={t('place.nextPhoto')}
            className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-background/80 backdrop-blur flex items-center justify-center hover:bg-background"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5">
            {photos.map((_, i) => (
              <span
                key={i}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  i === idx ? "w-5 bg-primary" : "w-1.5 bg-background/70",
                )}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

const PlaceContent = ({ placeId, onClose }: { placeId: string; onClose: () => void }) => {
  const { data, isLoading, error } = usePlaceDetails(placeId);
  const { t } = useLanguage();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="aspect-[4/3] w-full" />
        <div className="px-5 space-y-3">
          <Skeleton className="h-7 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 text-center">
        <p className="text-destructive text-sm">{(error as Error)?.message || t('place.failedToLoad')}</p>
        <Button onClick={onClose} variant="outline" className="mt-4">{t('place.close')}</Button>
      </div>
    );
  }

  const hasCoords = typeof data.latitude === "number" && typeof data.longitude === "number";
  const mapsUrl = hasCoords
    ? `https://www.google.com/maps/search/?api=1&query=${data.latitude},${data.longitude}`
    : data.address
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(data.address)}`
      : null;

  return (
    <div className="flex flex-col">
      <Gallery photos={data.photos} alt={data.name} />

      <div className="p-5 space-y-4 pb-10">
        <div>
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-xl font-bold leading-tight">{data.name}</h2>
            {data.rating != null && (
              <div className="shrink-0 flex items-center gap-1 text-sm font-semibold bg-accent text-accent-foreground rounded-full px-2.5 py-1">
                <Star className="h-3.5 w-3.5 fill-current" />
                {Number(data.rating).toFixed(1)}
              </div>
            )}
          </div>
          {!!data.types?.length && (
            <div className="flex flex-wrap gap-1.5 mt-2">
              {data.types.slice(0, 4).map((t) => (
                <span key={t} className="text-[11px] uppercase tracking-wide text-muted-foreground bg-muted rounded-full px-2 py-0.5">
                  {t.replace(/_/g, " ")}
                </span>
              ))}
            </div>
          )}
        </div>

        {data.description && (
          <p className="text-sm text-foreground/80 leading-relaxed whitespace-pre-line">
            {data.description}
          </p>
        )}

        {data.address && (
          <a
            href={mapsUrl || "#"}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-start gap-2.5 text-sm text-foreground hover:text-primary transition-colors"
          >
            <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
            <span>{data.address}</span>
          </a>
        )}

        {hasCoords && (
          <div className="space-y-2 pt-1">
            <MiniMap lat={data.latitude!} lng={data.longitude!} label={data.name} />
            <div className="flex justify-end">
              <Button
                variant="outline"
                size="sm"
                className="text-xs h-8"
                onClick={() => {
                  if (mapsUrl) window.open(mapsUrl, "_blank", "noopener,noreferrer");
                }}
              >
                <MapPin className="h-3.5 w-3.5 mr-1" />
                {t('place.viewOnMap')}
              </Button>
            </div>
          </div>
        )}

        <div className="space-y-2.5 text-sm pt-1">
          {data.phone && (
            <a href={`tel:${data.phone}`} className="flex items-center gap-2.5 text-foreground hover:text-primary transition-colors">
              <Phone className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span>{data.phone}</span>
            </a>
          )}
          {data.website && (
            <a
              href={data.website}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2.5 text-foreground hover:text-primary transition-colors break-all"
            >
              <Globe className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="truncate">{data.website.replace(/^https?:\/\//, "")}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-60" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

const PlaceDetailPanel = () => {
  const { openPlaceId, closePlace } = usePlaceDetail();
  const { t } = useLanguage();
  const isMobile = useIsMobile();
  const open = !!openPlaceId;

  if (isMobile) {
    // Use vaul Drawer directly so we can control snap height + custom overlay
    // that covers the entire screen (incl. sticky header).
    return (
      <DrawerPrimitiveRoot.Root
        open={open}
        onOpenChange={(o) => !o && closePlace()}
        shouldScaleBackground={false}
      >
        <DrawerPrimitiveRoot.Portal>
          <DrawerPrimitiveRoot.Overlay className="fixed inset-0 z-[200] bg-black/60" />
          <DrawerPrimitiveRoot.Content
            className="fixed inset-x-0 bottom-0 z-[201] flex flex-col rounded-t-[16px] border-t bg-background outline-none"
            style={{ height: "82vh" }}
          >
            {/* Drag handle (also acts as a draggable area) */}
            <div className="mx-auto mt-2.5 mb-1 h-1.5 w-12 rounded-full bg-muted-foreground/30 shrink-0" />
            <DrawerPrimitiveRoot.Title className="sr-only">{t('place.details')}</DrawerPrimitiveRoot.Title>
            <div className="flex-1 overflow-y-auto overscroll-contain">
              {openPlaceId && <PlaceContent placeId={openPlaceId} onClose={closePlace} />}
            </div>
          </DrawerPrimitiveRoot.Content>
        </DrawerPrimitiveRoot.Portal>
      </DrawerPrimitiveRoot.Root>
    );
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && closePlace()}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-md p-0 overflow-hidden flex flex-col"
      >
        <button
          onClick={closePlace}
          aria-label={t('place.close')}
          className="absolute right-3 top-3 z-10 h-9 w-9 rounded-full bg-background/90 backdrop-blur flex items-center justify-center shadow-md hover:bg-background"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="flex-1 overflow-y-auto">
          {openPlaceId && <PlaceContent placeId={openPlaceId} onClose={closePlace} />}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default PlaceDetailPanel;
