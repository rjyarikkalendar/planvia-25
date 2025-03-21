
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Plane, Map } from "lucide-react";
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import DestinationCard from "@/components/DestinationCard";
import { useLanguage } from "@/i18n";

// International destinations data
const internationalDestinations = [
  { 
    id: "11111111-1111-1111-1111-111111111111", 
    nameKey: {
      en: "Paris",
      es: "París",
      ru: "Париж"
    }, 
    image: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?q=80&w=2073&auto=format&fit=crop" 
  },
  { 
    id: "22222222-2222-2222-2222-222222222222", 
    nameKey: {
      en: "Barcelona",
      es: "Barcelona",
      ru: "Барселона"
    }, 
    image: "https://images.unsplash.com/photo-1583422409516-2895a77efded?q=80&w=2070&auto=format&fit=crop" 
  },
  { 
    id: "33333333-3333-3333-3333-333333333333", 
    nameKey: {
      en: "Tokyo",
      es: "Tokio",
      ru: "Токио"
    }, 
    image: "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?q=80&w=1988&auto=format&fit=crop" 
  },
  { 
    id: "44444444-4444-4444-4444-444444444444", 
    nameKey: {
      en: "New York",
      es: "Nueva York",
      ru: "Нью-Йорк"
    }, 
    image: "https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?q=80&w=2070&auto=format&fit=crop" 
  },
  { 
    id: "55555555-5555-5555-5555-555555555555", 
    nameKey: {
      en: "Rome",
      es: "Roma",
      ru: "Рим"
    }, 
    image: "https://images.unsplash.com/photo-1552832230-c0197dd311b5?q=80&w=1996&auto=format&fit=crop" 
  },
  { 
    id: "66666666-6666-6666-6666-666666666666", 
    nameKey: {
      en: "Istanbul",
      es: "Estambul",
      ru: "Стамбул"
    }, 
    image: "https://images.unsplash.com/photo-1527838832700-5059252407fa?q=80&w=1998&auto=format&fit=crop" 
  },
  { 
    id: "77777777-7777-7777-7777-777777777777", 
    nameKey: {
      en: "Bangkok",
      es: "Bangkok",
      ru: "Бангкок"
    }, 
    image: "https://images.unsplash.com/photo-1563492065599-3520f775eeed?q=80&w=2074&auto=format&fit=crop" 
  },
  { 
    id: "88888888-8888-8888-8888-888888888888", 
    nameKey: {
      en: "London",
      es: "Londres",
      ru: "Лондон"
    }, 
    image: "https://images.unsplash.com/photo-1505761671935-60b3a7427bad?q=80&w=2070&auto=format&fit=crop" 
  },
];

const Home = () => {
  const { t, language } = useLanguage();
  const [shuffledDestinations, setShuffledDestinations] = useState(internationalDestinations);

  // Shuffle destinations for more dynamic display
  useEffect(() => {
    const shuffled = [...internationalDestinations].sort(() => Math.random() - 0.5);
    setShuffledDestinations(shuffled);
  }, []);

  return (
    <div className="min-h-screen bg-[#D3E4FD1A]">
      <Header 
        showBackButton={false} 
        showTabs={false}
      />

      <main className="container mx-auto px-4 py-6 space-y-8">
        {/* Banner with reduced opacity */}
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="w-full rounded-2xl overflow-hidden relative h-48 md:h-64"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-[#FF7F51]/45 to-[#FEC6A1]/35 z-10" />
          <img 
            src="https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=2021&auto=format&fit=crop" 
            alt="Travel Banner" 
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 flex flex-col justify-center items-center z-20 p-6 text-center">
            <h1 className="text-white text-3xl md:text-4xl font-bold drop-shadow-lg mb-2">
              {t('exploreWorld')}
            </h1>
            <p className="text-white text-lg md:text-xl drop-shadow-md">
              {t('planTravel')}
            </p>
          </div>
        </motion.div>

        {/* Action Buttons */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="flex justify-center gap-4 flex-wrap"
        >
          <Button 
            size="lg" 
            className="bg-[#FF7F51] hover:bg-[#FF7F51]/90 text-white font-medium text-lg py-6 px-8"
          >
            <Plane className="mr-2 h-5 w-5" />
            {t('chooseDestination')}
          </Button>
          
          <Link to="/ai-planner">
            <Button 
              size="lg" 
              className="bg-[#4A8CFF] hover:bg-[#4A8CFF]/90 text-white font-medium text-lg py-6 px-8"
            >
              <Map className="mr-2 h-5 w-5" />
              {t('createPlanWithAI')}
            </Button>
          </Link>
        </motion.div>

        {/* Destinations Grid */}
        <div className="pt-4">
          <h2 className="text-2xl font-medium text-black mb-6">{t('popularDestinations')}</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {shuffledDestinations.map((destination, index) => (
              <DestinationCard
                key={destination.id}
                id={destination.id}
                name={destination.nameKey[language]}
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
