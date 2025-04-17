
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { useLocalizedContent } from "@/hooks/useLocalizedContent";

interface EventProps {
  event: {
    title: string;
    subtitle?: string;
    address: string;
    description?: string;
    images: string[];
    multilingual?: any;
  };
}

const EventCard = ({ event }: EventProps) => {
  // Use our localization hook
  const localizedEvent = useLocalizedContent({
    name: event.title,
    address: event.address,
    description: event.description,
    multilingual: event.multilingual
  });
  
  return (
    <motion.div
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className="animate-fadeIn"
    >
      <Card className="overflow-hidden bg-white shadow-sm">
        <div className="flex gap-4 p-4">
          <div className="w-20 h-20 flex-shrink-0">
            <img
              src={event.images?.[0] || '/placeholder.svg'}
              alt={localizedEvent?.name || event.title}
              className="w-full h-full object-cover rounded-xl"
            />
          </div>
          <div className="flex flex-col justify-center flex-1 min-w-0">
            <h3 className="font-medium text-base truncate text-black">
              {localizedEvent?.name || event.title}
            </h3>
            <p className="text-sm text-[#8B8B8B] line-clamp-2">
              {localizedEvent?.description || event.description}
            </p>
            <p className="text-sm text-[#8B8B8B] truncate mt-1">
              {localizedEvent?.address || event.address}
            </p>
          </div>
        </div>
      </Card>
    </motion.div>
  );
};

export default EventCard;
