
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { ChevronLeft, Plus, Settings2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import TripDay from "@/components/TripDay";

const mockData = {
  city: "Барселона",
  days: [
    {
      dayNumber: 1,
      events: [
        {
          title: "Готический квартал",
          subtitle: "Исторический центр Барселоны",
          address: "Barri Gòtic, 08002",
          description: "Готический квартал (Barri Gòtic) — исторический центр Барселоны...",
          image: "https://upload.wikimedia.org/wikipedia/commons/3/3a/Barri_G%C3%B2tic_de_Barcelona.jpg"
        },
        {
          title: "Кафедральный собор Барселоны",
          address: "Pla de la Seu, s/n, 08002",
          description: "Кафедральный собор Святого Креста и Святой Евлалии...",
          image: "https://upload.wikimedia.org/wikipedia/commons/1/1e/Catedral_de_la_Santa_Creu_i_Santa_Eul%C3%A0lia.jpg"
        },
        {
          title: "Храм Санта-Мария-дель-Пи",
          address: "Plaça del Pi, 7, 08002",
          description: "Базилика Санта-Мария-дель-Пи — готическая церковь XIV века...",
          image: "https://upload.wikimedia.org/wikipedia/commons/9/9d/Santa_Maria_del_Pi_Barcelona.jpg"
        }
      ]
    },
    {
      dayNumber: 2,
      events: [
        {
          title: "Дом Бальо",
          address: "Passeig de Gràcia, 43, 08007",
          description: "Дом Бальо — знаменитое здание, спроектированное Антонио Гауди...",
          image: "https://upload.wikimedia.org/wikipedia/commons/a/a7/Casa_Batll%C3%B3_%28Barcelona%29.jpg"
        },
        {
          title: "Дом Мила",
          address: "Passeig de Gràcia, 92, 08008",
          description: "Дом Мила, также известный как Ла Педрера...",
          image: "https://upload.wikimedia.org/wikipedia/commons/5/5a/Casa_Mil%C3%A0_%28La_Pedrera%29.jpg"
        },
        {
          title: "Дом Висенс",
          address: "Carrer de les Carolines, 20-26, 08012",
          description: "Дом Висенс — первое значительное произведение Антонио Гауди...",
          image: "https://upload.wikimedia.org/wikipedia/commons/3/3d/Casa_Vicens_%28Barcelona%29.jpg"
        }
      ]
    }
  ]
};

const Index = () => {
  return (
    <div className="min-h-screen bg-[#F1F5FB]">
      <header className="sticky top-0 z-50 bg-white shadow-sm">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="text-black">
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <h1 className="text-xl font-medium text-black">{mockData.city}</h1>
          </div>
          <Button variant="ghost" size="icon" className="text-black">
            <Settings2 className="h-5 w-5" />
          </Button>
        </div>
        <div className="container mx-auto px-4 pb-3">
          <div className="flex gap-4">
            <Button
              variant="link"
              className="text-[#FF7F51] border-b-2 border-[#FF7F51] px-0 font-medium"
            >
              План
            </Button>
            <Link to="/route">
              <Button variant="link" className="text-[#8B8B8B] px-0 font-medium hover:text-[#FF7F51]">
                Маршрут
              </Button>
            </Link>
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
          <Card className="p-4 flex items-center justify-center gap-2 text-[#8B8B8B] hover:text-[#FF7F51] transition-colors bg-white shadow-sm">
            <Plus className="h-5 w-5" />
            <span className="font-medium">Добавить день</span>
          </Card>
        </motion.button>
      </main>
    </div>
  );
};

export default Index;
