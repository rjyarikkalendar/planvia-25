
import { motion } from "framer-motion";
import { GripVertical, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useLocalizedContent } from "@/hooks/useLocalizedContent";
import { useLanguage } from "@/i18n";
import { usePlaceDetail } from "@/contexts/PlaceDetailContext";
import OptimizedImage from './OptimizedImage';

interface EventProps {
  event: {
    placeId?: string;
    title: string;
    subtitle?: string;
    address: string;
    description?: string;
    images: string[];
    multilingual?: any;
  };
  isDragging?: boolean;
  onDelete?: () => void;
}

const EventCard = ({ event, isDragging, onDelete }: EventProps) => {
  const { t } = useLanguage();
  const { openPlace } = usePlaceDetail();
  const localizedEvent = useLocalizedContent({
    name: event.title,
    address: event.address,
    description: event.description,
    multilingual: event.multilingual,
  });

  const handleOpen = (e: React.MouseEvent) => {
    if (!event.placeId) return;
    e.stopPropagation();
    openPlace(event.placeId);
  };

  return (
    <Card className={`overflow-hidden bg-card shadow-sm transition-shadow ${isDragging ? "shadow-xl ring-2 ring-primary/30" : ""}`}>
      <div className="flex gap-3 p-4 items-center">
        <div className="flex-shrink-0 text-muted-foreground/40 cursor-grab active:cursor-grabbing">
          <GripVertical className="h-5 w-5" />
        </div>
        <button
          type="button"
          onClick={handleOpen}
          className="flex flex-1 min-w-0 items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
          aria-label={localizedEvent?.name || event.title}
        >
          <div className="w-20 h-20 flex-shrink-0 rounded-xl overflow-hidden">
            <OptimizedImage
              src={event.images?.[0] || "/placeholder.svg"}
              alt={localizedEvent?.name || event.title}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="flex flex-col justify-center flex-1 min-w-0">
            <h3 className="font-medium text-base truncate text-foreground hover:text-primary transition-colors">
              {localizedEvent?.name || event.title}
            </h3>
            <p className="text-sm text-muted-foreground line-clamp-2">
              {localizedEvent?.description || event.description}
            </p>
            <p className="text-sm text-muted-foreground truncate mt-1">
              {localizedEvent?.address || event.address}
            </p>
          </div>
        </button>
        {onDelete && (
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="flex-shrink-0 p-2 rounded-full hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
            title={t("deletePlace")}
          >
            <Trash2 className="h-4 w-4" />
          </motion.button>
        )}
      </div>
    </Card>
  );
};

export default EventCard;
