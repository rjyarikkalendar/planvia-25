
import { useState } from "react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TripFilters, aiTripPlannerService } from "@/services/aiTripPlannerService";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Drawer, DrawerContent, DrawerTrigger } from "@/components/ui/drawer";
import { DestinationSelector } from "@/components/DestinationSelector";

// Filter categories and options (без destinations)
const filterCategories = [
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
  const navigate = useNavigate();
  const [selectedTab, setSelectedTab] = useState("destinations");
  const [selectedFilters, setSelectedFilters] = useState<TripFilters>({
    destinations: [],
    activities: [],
    duration: [],
    budget: [],
  });
  
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiResponse, setAiResponse] = useState<any>(null);
  const [selectedModel, setSelectedModel] = useState<'openai' | 'dashscope'>('dashscope');

  const handleFilterClick = (category: keyof TripFilters, filterId: string) => {
    setSelectedFilters((prev) => {
      const isSelected = prev[category]?.includes(filterId);
      if (isSelected) {
        return {
          ...prev,
          [category]: prev[category]?.filter((id) => id !== filterId),
        };
      } else {
        return {
          ...prev,
          [category]: [...(prev[category] || []), filterId],
        };
      }
    });
  };

  const handleDestinationChange = (destinations: string[]) => {
    setSelectedFilters(prev => ({
      ...prev,
      destinations
    }));
  };

  const currentCategory = filterCategories.find((cat) => cat.id === selectedTab);

  const handleGeneratePlan = async () => {
    try {
      // Check if at least some filters are selected
      const hasFilters = Object.values(selectedFilters).some(arr => arr && arr.length > 0);
      
      if (!hasFilters) {
        toast.warning(t("selectFiltersFirst"));
        return;
      }

      setIsGenerating(true);
      setAiResponse(null);
      
      console.log("Generating plan with filters:", selectedFilters);
      console.log("Using AI model:", selectedModel);
      
      const response = await aiTripPlannerService.generateTripPlan(selectedFilters, selectedModel);
      
      console.log("Received response:", response);
      
      if (response.success && response.content) {
        setAiResponse(response.content);
        toast.success(t("planGenerated"));
        
        // If we have a tripPlanId, navigate to the created plan
        if (response.tripPlanId) {
          const message = language === 'ru' ? "Переходим к созданному плану..." :
                         language === 'es' ? "Navegando al plan creado..." :
                         "Navigating to created plan...";
          
          toast.success(message);
          
          setTimeout(() => {
            navigate(`/plan/${response.tripPlanId}`);
          }, 1500);
        }
      } else {
        console.error("Generation failed:", response);
        
        // Show more detailed error message
        const errorMessage = response.error || t("errorGenerating");
        const detailedError = response.details ? ` (${response.details})` : '';
        
        toast.error(errorMessage + detailedError);
        
        // If we have raw content, show it for debugging
        if (response.rawContent) {
          console.error("Raw AI response:", response.rawContent);
        }
      }
    } catch (error) {
      console.error("Error in plan generation:", error);
      toast.error(`${t("errorOccurred")}: ${error.message}`);
    } finally {
      setIsGenerating(false);
    }
  };

  // Function to render structured trip plan
  const renderStructuredPlan = (planData: any) => {
    if (aiTripPlannerService.isStructuredTripPlan(planData)) {
      const plan = planData;
      const currentLang = language as 'ru' | 'en' | 'es';
      
      return (
        <div className="space-y-6">
          <div className="text-center">
            <h3 className="text-2xl font-bold mb-2">
              {plan.multilingual[currentLang]?.title || plan.multilingual.en.title}
            </h3>
            <p className="text-gray-600">
              {plan.multilingual[currentLang]?.description || plan.multilingual.en.description}
            </p>
          </div>
          
          {plan.data.map((day) => (
            <div key={day.day} className="border-l-4 border-[#FF7F51] pl-4">
              <h4 className="text-lg font-semibold mb-3">
                {language === 'ru' && `День ${day.day}`}
                {language === 'en' && `Day ${day.day}`}
                {language === 'es' && `Día ${day.day}`}
              </h4>
              
              <div className="space-y-3">
                {day.places.map((place, index) => (
                  <div key={index} className="bg-gray-50 p-3 rounded-lg">
                    <h5 className="font-medium text-[#FF7F51]">
                      {place.multilingual?.[currentLang]?.title || place.name}
                    </h5>
                    <p className="text-sm text-gray-600 mt-1">
                      {place.multilingual?.[currentLang]?.description || place.description}
                    </p>
                    {place.address && (
                      <p className="text-xs text-gray-500 mt-1">📍 {place.address}</p>
                    )}
                    {place.rating && (
                      <p className="text-xs text-gray-500">⭐ {place.rating}/5</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      );
    }
    
    // Fallback for text responses
    return (
      <div 
        className="prose prose-slate max-w-none" 
        dangerouslySetInnerHTML={{ 
          __html: typeof planData === 'string' 
            ? planData.replace(/\n\n/g, '<br/><br/>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            : JSON.stringify(planData, null, 2)
        }}
      />
    );
  };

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
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-medium">{t("selectPreferences")}</h2>
                
                <Drawer>
                  <DrawerTrigger asChild>
                    <Button variant="outline" size="sm">
                      {selectedModel === 'dashscope' ? 'Qwen 2.5 Max-Plus' : 'GPT-4o'}
                    </Button>
                  </DrawerTrigger>
                  <DrawerContent>
                    <div className="p-6 space-y-4">
                      <h3 className="text-lg font-medium">{t("selectAiModel")}</h3>
                      <RadioGroup 
                        value={selectedModel} 
                        onValueChange={(value) => setSelectedModel(value as 'openai' | 'dashscope')}
                      >
                        <div className="flex items-center space-x-2 mb-3">
                          <RadioGroupItem value="dashscope" id="dashscope" />
                          <Label htmlFor="dashscope" className="font-medium">Qwen 2.5 Max-Plus (DashScope)</Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="openai" id="openai" />
                          <Label htmlFor="openai" className="font-medium">GPT-4o (OpenAI)</Label>
                        </div>
                      </RadioGroup>
                    </div>
                  </DrawerContent>
                </Drawer>
              </div>
              
              <Tabs value={selectedTab} onValueChange={setSelectedTab} className="w-full">
                <TabsList className="grid grid-cols-4 mb-6">
                  <TabsTrigger value="destinations" className="text-sm">
                    {t("destinations")}
                  </TabsTrigger>
                  {filterCategories.map((category) => (
                    <TabsTrigger key={category.id} value={category.id} className="text-sm">
                      {t(category.id)}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              
              {selectedTab === "destinations" ? (
                <DestinationSelector 
                  selectedDestinations={selectedFilters.destinations || []}
                  onDestinationChange={handleDestinationChange}
                />
              ) : (
                <div className="flex flex-wrap gap-2">
                  {currentCategory?.options.map((option) => (
                    <Button
                      key={option.id}
                      variant={selectedFilters[selectedTab as keyof TripFilters]?.includes(option.id) ? "default" : "outline"}
                      size="sm"
                      onClick={() => handleFilterClick(selectedTab as keyof TripFilters, option.id)}
                      className={selectedFilters[selectedTab as keyof TripFilters]?.includes(option.id) 
                        ? "bg-[#FF7F51] hover:bg-[#FF7F51]/90" 
                        : ""
                      }
                    >
                      {option.label[language]}
                    </Button>
                  ))}
                </div>
              )}

              <div className="mt-6">
                <Button 
                  onClick={handleGeneratePlan}
                  disabled={isGenerating}
                  className="w-full bg-[#FF7F51] hover:bg-[#FF7F51]/90"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      {t("generating")}
                    </>
                  ) : (
                    t("generatePlan")
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* AI Response Area */}
          {aiResponse ? (
            <Card className="rounded-xl shadow-md border-none">
              <CardContent className="p-6">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-semibold">{t("yourTripPlan")}</h3>
                  <Button variant="outline" size="sm">
                    <Save className="mr-2 h-4 w-4" />
                    {t("savePlan")}
                  </Button>
                </div>
                {renderStructuredPlan(aiResponse)}
              </CardContent>
            </Card>
          ) : !isGenerating && (
            <div className="min-h-[200px] rounded-xl bg-white/50 shadow-sm border border-gray-100 p-6 flex items-center justify-center">
              <p className="text-gray-400 text-center">
                {language === 'en' && "Select filters and generate your personalized travel plan"}
                {language === 'es' && "Selecciona filtros y genera tu plan de viaje personalizado"}
                {language === 'ru' && "Выберите фильтры и создайте свой персонализированный план путешествия"}
              </p>
            </div>
          )}
        </motion.div>
      </main>
    </div>
  );
};

export default AiPlanner;
