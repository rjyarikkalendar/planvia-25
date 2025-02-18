
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { ChevronLeft, Plus, Settings2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import TripDay from "@/components/TripDay";

const mockData = {
  city: "Нижний Новгород",
  days: [
    {
      dayNumber: 1,
      events: [
        {
          title: "Квест по Нижегородскому кремлю",
          subtitle: "«Тайны красных стен»",
          address: "Нижний Новгород, пр-кт Мира, 80",
          image: "/lovable-uploads/03d4167a-cf05-47d6-8fda-bcb29e3dc858.png"
        },
        {
          title: "Чкаловская лестница",
          address: "Нижний Новгород, пр-кт Мира, 80",
          image: "/lovable-uploads/8b93fd9a-835e-48dc-99e2-8e4f271c51f2.png"
        },
        {
          title: "Ribs — три кухни мира",
          address: "Нижний Новгород, пр-кт Мира, 80",
          image: "/placeholder.svg"
        }
      ]
    },
    {
      dayNumber: 2,
      events: [
        {
          title: "Ribs — три кухни мира",
          address: "Нижний Новгород, пр-кт Мира, 80",
          image: "/lovable-uploads/03d4167a-cf05-47d6-8fda-bcb29e3dc858.png"
        },
        {
          title: "Чкаловская лестница",
          address: "Нижний Новгород, пр-кт Мира, 80",
          image: "/lovable-uploads/8b93fd9a-835e-48dc-99e2-8e4f271c51f2.png"
        }
      ]
    }
  ]
};

const Index = () => {
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="sticky top-0 z-50 bg-white border-b">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon">
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <h1 className="text-xl font-semibold">{mockData.city}</h1>
          </div>
          <Button variant="ghost" size="icon">
            <Settings2 className="h-5 w-5" />
          </Button>
        </div>
        <div className="container mx-auto px-4 pb-3">
          <div className="flex gap-4">
            <Button
              variant="link"
              className="text-primary border-b-2 border-primary px-0"
            >
              План
            </Button>
            <Button variant="link" className="text-gray-500 px-0">
              Маршрут
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 space-y-6">
        {mockData.days.map((day) => (
          <TripDay key={day.dayNumber} day={day} />
        ))}
        
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="w-full"
        >
          <Card className="p-4 flex items-center justify-center gap-2 text-gray-500 hover:text-primary transition-colors">
            <Plus className="h-5 w-5" />
            <span>Добавить день</span>
          </Card>
        </motion.button>
      </main>
    </div>
  );
};

export default Index;
