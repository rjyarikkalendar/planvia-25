
import { motion } from "framer-motion";
import { Plus, Settings2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Event } from "@/data/tripData";
import EventCard from "./EventCard";
import { useLanguage } from "@/i18n";

interface DayProps {
  day: {
    dayNumber: number;
    events: Event[];
  };
}

const TripDay = ({ day }: DayProps) => {
  const { t } = useLanguage();

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="space-y-3"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-2xl font-bold text-black">{String(day.dayNumber).padStart(2, '0')}</span>
          <span className="text-[#8B8B8B]">{t('day')}</span>
        </div>
        <div className="flex gap-2">
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className="p-2 rounded-full hover:bg-black/5"
          >
            <Plus className="h-5 w-5 text-[#8B8B8B]" />
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className="p-2 rounded-full hover:bg-black/5"
          >
            <Settings2 className="h-5 w-5 text-[#8B8B8B]" />
          </motion.button>
        </div>
      </div>

      <div className="space-y-3">
        {day.events.map((event) => (
          <EventCard 
            key={event.id} 
            event={{
              title: event.name,
              description: event.description,
              address: event.adress,
              images: event.images || [],
              multilingual: event.multilingual || undefined
            }} 
          />
        ))}
      </div>
    </motion.div>
  );
};

export default TripDay;
