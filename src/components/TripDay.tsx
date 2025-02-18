
import { motion } from "framer-motion";
import { Plus, Settings2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import EventCard from "./EventCard";

interface Event {
  title: string;
  subtitle?: string;
  address: string;
  description?: string;
  image: string;
}

interface DayProps {
  day: {
    dayNumber: number;
    events: Event[];
  };
}

const TripDay = ({ day }: DayProps) => {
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
          <span className="text-black/50">день</span>
        </div>
        <div className="flex gap-2">
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className="p-2 rounded-full hover:bg-[#54A3FF]/30"
          >
            <Plus className="h-5 w-5 text-black/50" />
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className="p-2 rounded-full hover:bg-[#54A3FF]/30"
          >
            <Settings2 className="h-5 w-5 text-black/50" />
          </motion.button>
        </div>
      </div>

      <div className="space-y-3">
        {day.events.map((event, index) => (
          <EventCard key={index} event={event} />
        ))}
      </div>
    </motion.div>
  );
};

export default TripDay;
