
import { useState } from "react";
import { motion } from "framer-motion";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

// Filter categories and options
const filterCategories = [
  {
    id: "destinations",
    options: [
      { id: "europe", label: { en: "Europe", es: "Europa", ru: "Европа" } },
      { id: "asia", label: { en: "Asia", es: "Asia", ru: "Азия" } },
      { id: "americas", label: { en: "Americas", es: "Américas", ru: "Америка" } },
      { id: "africa", label: { en: "Africa", es: "África", ru: "Африка" } },
      { id: "oceania", label: { en: "Oceania", es: "Oceanía", ru: "Океания" } },
    ],
  },
  {
    id: "activities",
    options: [
      { id: "beach", label: { en: "Beach", es: "Playa", ru: "Пляж" } },
      { id: "culture", label: { en: "Culture", es: "Cultura", ru: "Культура" } },
      { id: "nature", label: { en: "Nature", es: "Naturaleza", ru: "Природа" } },
      { id: "food", label: { en: "Food", es: "Gastronomía", ru: "Кухня" } },
      { id: "adventure", label: { en: "Adventure", es: "Aventura", ru: "Приключения" } },
    ],
  },
  {
    id: "duration",
    options: [
      { id: "weekend", label: { en: "Weekend", es: "Fin de semana", ru: "Выходные" } },
      { id: "week", label: { en: "1 Week", es: "1 Semana", ru: "1 Неделя" } },
      { id: "twoweeks", label: { en: "2 Weeks", es: "2 Semanas", ru: "2 Недели" } },
      { id: "month", label: { en: "1+ Month", es: "1+ Mes", ru: "1+ Месяц" } },
    ],
  },
  {
    id: "budget",
    options: [
      { id: "budget", label: { en: "Budget", es: "Económico", ru: "Бюджетно" } },
      { id: "midrange", label: { en: "Mid-range", es: "Medio", ru: "Средний" } },
      { id: "luxury", label: { en: "Luxury", es: "Lujo", ru: "Люкс" } },
    ],
  },
];

const AiPlanner = () => {
  const { t, language } = useLanguage();
  const [selectedTab, setSelectedTab] = useState("destinations");
  const [selectedFilters, setSelectedFilters] = useState<Record<string, string[]>>({
    destinations: [],
    activities: [],
    duration: [],
    budget: [],
  });

  const handleFilterClick = (category: string, filterId: string) => {
    setSelectedFilters((prev) => {
      const isSelected = prev[category].includes(filterId);
      if (isSelected) {
        return {
          ...prev,
          [category]: prev[category].filter((id) => id !== filterId),
        };
      } else {
        return {
          ...prev,
          [category]: [...prev[category], filterId],
        };
      }
    });
  };

  const currentCategory = filterCategories.find((cat) => cat.id === selectedTab) || filterCategories[0];

  return (
    <div className="min-h-screen bg-[#D3E4FD1A]">
      <Header 
        title={t("aiPlanner")} 
        showTabs={false}
      />

      <main className="container mx-auto px-4 py-6 space-y-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="space-y-6"
        >
          <Card className="rounded-xl shadow-md border-none">
            <CardContent className="p-6">
              <h2 className="text-xl font-medium mb-4">{t("startConversation")}</h2>
              
              <Tabs value={selectedTab} onValueChange={setSelectedTab} className="w-full">
                <TabsList className="grid grid-cols-4 mb-6">
                  {filterCategories.map((category) => (
                    <TabsTrigger key={category.id} value={category.id} className="text-sm">
                      {t(category.id)}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              
              <div className="flex flex-wrap gap-2">
                {currentCategory.options.map((option) => (
                  <Button
                    key={option.id}
                    variant={selectedFilters[selectedTab].includes(option.id) ? "default" : "outline"}
                    size="sm"
                    onClick={() => handleFilterClick(selectedTab, option.id)}
                    className={selectedFilters[selectedTab].includes(option.id) 
                      ? "bg-[#FF7F51] hover:bg-[#FF7F51]/90" 
                      : ""
                    }
                  >
                    {option.label[language]}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Placeholder for the chat/responses from AI */}
          <div className="min-h-[300px] rounded-xl bg-white/50 shadow-sm border border-gray-100 p-6 flex items-center justify-center">
            <p className="text-gray-400 text-center">
              {language === 'en' && "Select filters and start planning your trip"}
              {language === 'es' && "Selecciona filtros y comienza a planificar tu viaje"}
              {language === 'ru' && "Выберите фильтры и начните планировать своё путешествие"}
            </p>
          </div>
        </motion.div>
      </main>
    </div>
  );
};

export default AiPlanner;
