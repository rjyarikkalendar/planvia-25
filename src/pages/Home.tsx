
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Plane } from "lucide-react";
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import DestinationCard from "@/components/DestinationCard";

// Демо данные для направлений
const demoDestinations = [
  { 
    id: "11111111-1111-1111-1111-111111111111", 
    name: "Санкт-Петербург", 
    image: "https://images.unsplash.com/photo-1556610961-2fecc5927173?q=80&w=2070&auto=format&fit=crop" 
  },
  { 
    id: "22222222-2222-2222-2222-222222222222", 
    name: "Москва", 
    image: "https://images.unsplash.com/photo-1513326738677-b964603b136d?q=80&w=2049&auto=format&fit=crop" 
  },
  { 
    id: "33333333-3333-3333-3333-333333333333", 
    name: "Казань", 
    image: "https://images.unsplash.com/photo-1600421539016-cc3f0866d2a0?q=80&w=2070&auto=format&fit=crop" 
  },
  { 
    id: "44444444-4444-4444-4444-444444444444", 
    name: "Сочи", 
    image: "https://images.unsplash.com/photo-1605200545388-13dfda3210f2?q=80&w=2070&auto=format&fit=crop" 
  },
  { 
    id: "55555555-5555-5555-5555-555555555555", 
    name: "Калининград", 
    image: "https://images.unsplash.com/photo-1622129710676-47c9c77c7e4f?q=80&w=2071&auto=format&fit=crop" 
  },
  { 
    id: "66666666-6666-6666-6666-666666666666", 
    name: "Владивосток", 
    image: "https://images.unsplash.com/photo-1675333277676-1e2f456745e4?q=80&w=2070&auto=format&fit=crop" 
  },
];

const Home = () => {
  const [shuffledDestinations, setShuffledDestinations] = useState(demoDestinations);

  // Перемешиваем направления для более динамичного отображения
  useEffect(() => {
    const shuffled = [...demoDestinations].sort(() => Math.random() - 0.5);
    setShuffledDestinations(shuffled);
  }, []);

  return (
    <div className="min-h-screen bg-[#D3E4FD1A]">
      <Header 
        showBackButton={false} 
        showTabs={false}
      />

      <main className="container mx-auto px-4 py-6 space-y-8">
        {/* Баннер */}
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="w-full rounded-2xl overflow-hidden relative h-48 md:h-64"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-[#FF7F51]/90 to-[#FEC6A1]/70 z-10" />
          <img 
            src="https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=2021&auto=format&fit=crop" 
            alt="Travel Banner" 
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 flex flex-col justify-center items-center z-20 p-6 text-center">
            <h1 className="text-white text-3xl md:text-4xl font-bold drop-shadow-lg mb-2">
              Исследуйте мир с PlanVia
            </h1>
            <p className="text-white text-lg md:text-xl drop-shadow-md">
              Планируйте свои путешествия легко и удобно
            </p>
          </div>
        </motion.div>

        {/* Кнопка выбора направления */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="flex justify-center"
        >
          <Button 
            size="lg" 
            className="bg-[#FF7F51] hover:bg-[#FF7F51]/90 text-white font-medium text-lg py-6 px-8"
          >
            <Plane className="mr-2 h-5 w-5" />
            Выбрать направление
          </Button>
        </motion.div>

        {/* Стена с направлениями */}
        <div className="pt-4">
          <h2 className="text-2xl font-medium text-black mb-6">Популярные направления</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {shuffledDestinations.map((destination, index) => (
              <DestinationCard
                key={destination.id}
                id={destination.id}
                name={destination.name}
                image={destination.image}
                delay={index}
              />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
};

export default Home;
