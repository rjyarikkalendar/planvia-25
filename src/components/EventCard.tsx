
import { motion } from "framer-motion";
import { GripVertical, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { useLocalizedContent } from "@/hooks/useLocalizedContent";
import { useLanguage } from "@/i18n";
import { usePlaceDetail } from "@/contexts/PlaceDetailContext";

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
    <Card className={`overflow-hidden bg-white shadow-sm transition-shadow ${isDragging ? "shadow-xl ring-2 ring-primary/30" : ""}`}>
      <div className="flex gap-3 p-4 items-center">
        <div className="flex-shrink-0 text-muted-foreground/40 cursor-grab active:cursor-grabbing">
          <GripVertical className="h-5 w-5" />
        </div>
        <button
          type="button"
          onClick={handleOpen}
          className="w-20 h-20 flex-shrink-0 rounded-xl overflow-hidden focus:outline-none focus:ring-2 focus:ring-primary"
          aria-label={localizedEvent?.name || event.title}
        >
          <img
            src={event.images?.[0] || "/placeholder.svg"}
            alt={localizedEvent?.name || event.title}
            className="w-full h-full object-cover"
          />
        </button>
        <div className="flex flex-col justify-center flex-1 min-w-0">
          <button type="button" onClick={handleOpen} className="text-left focus:outline-none">
            <h3 className="font-medium text-base truncate text-black hover:text-primary transition-colors">
              {localizedEvent?.name || event.title}
            </h3>
          </button>
          <p className="text-sm text-[#8B8B8B] line-clamp-2">
            {localizedEvent?.description || event.description}
          </p>
          <p className="text-sm text-[#8B8B8B] truncate mt-1">
            {localizedEvent?.address || event.address}
          </p>
        </div>
        {onDelete && (
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="flex-shrink-0 p-2 rounded-full hover:bg-red-50 text-muted-foreground/40 hover:text-red-500 transition-colors"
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
