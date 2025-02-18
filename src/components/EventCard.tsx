
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";

interface EventProps {
  event: {
    title: string;
    subtitle?: string;
    address: string;
    image: string;
  };
}

const EventCard = ({ event }: EventProps) => {
  return (
    <motion.div
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
    >
      <Card className="overflow-hidden">
        <div className="flex gap-4 p-4">
          <div className="w-20 h-20 flex-shrink-0">
            <img
              src={event.image}
              alt={event.title}
              className="w-full h-full object-cover rounded-lg"
            />
          </div>
          <div className="flex flex-col justify-center">
            <h3 className="font-medium text-base">{event.title}</h3>
            {event.subtitle && (
              <p className="text-sm text-gray-500">{event.subtitle}</p>
            )}
            <p className="text-sm text-gray-500">{event.address}</p>
          </div>
        </div>
      </Card>
    </motion.div>
  );
};

export default EventCard;
