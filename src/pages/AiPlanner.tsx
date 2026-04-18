import { useState } from "react";
import { DestinationLocation, DynamicDestinationSelector } from "@/components/DynamicDestinationSelector";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import MainNav from "@/components/MainNav";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n";
import { TripFilters, aiTripPlannerService } from "@/services/aiTripPlannerService";
import { toast } from "sonner";
import { useGenerationProgress } from "@/contexts/GenerationProgressContext";
import { GenerationOverlay } from "@/components/GenerationOverlay";
import {
  Loader2,
  MapPin,
  Compass,
  Clock,
  Wallet,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  Check,
  Star,
  Calendar,
  Mountain,
  Waves,
  UtensilsCrossed,
  Zap,
  Landmark,
  Music,
} from "lucide-react";

// Step definitions
const STEPS = [
  { id: "destinations", icon: MapPin, labelRu: "Направление", labelEn: "Destination" },
  { id: "activities",   icon: Compass, labelRu: "Активности",  labelEn: "Activities" },
  { id: "duration",     icon: Clock,   labelRu: "Длительность", labelEn: "Duration" },
  { id: "budget",       icon: Wallet,  labelRu: "Бюджет",       labelEn: "Budget" },
];

const activityOptions = [
  { id: "beach",         icon: Waves,           labelRu: "Пляж",                  labelEn: "Beach" },
  { id: "culture",       icon: Landmark,        labelRu: "Культура",              labelEn: "Culture" },
  { id: "nature",        icon: Mountain,        labelRu: "Природа",               labelEn: "Nature" },
  { id: "food",          icon: UtensilsCrossed, labelRu: "Кухня",                 labelEn: "Food & Drink" },
  { id: "adventure",     icon: Zap,             labelRu: "Приключения",           labelEn: "Adventure" },
  { id: "entertainment", icon: Music,           labelRu: "Индустрия развлечений", labelEn: "Entertainment" },
];

const durationOptions = [
  { id: "weekend",   labelRu: "Выходные",  labelEn: "Weekend",  days: "2–3" },
  { id: "week",      labelRu: "1 Неделя",  labelEn: "1 Week",   days: "7" },
  { id: "twoweeks",  labelRu: "2 Недели",  labelEn: "2 Weeks",  days: "14" },
  { id: "month",     labelRu: "1+ Месяц",  labelEn: "1+ Month", days: "30+" },
];

const budgetOptions = [
  { id: "budget",    labelRu: "Бюджетно",    labelEn: "Budget",   desc: "< $50/day",  color: "text-emerald-600" },
  { id: "midrange",  labelRu: "Средний",     labelEn: "Mid-range",desc: "$50–150/day", color: "text-blue-600" },
  { id: "luxury",    labelRu: "Люкс",        labelEn: "Luxury",   desc: "$150+/day",  color: "text-amber-600" },
];

const slideVariants = {
  enter: (dir: number) => ({ x: dir > 0 ? 60 : -60, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit:  (dir: number) => ({ x: dir > 0 ? -60 : 60, opacity: 0 }),
};

const AiPlanner = () => {
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const { startTracking } = useGenerationProgress();

  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [selectedFilters, setSelectedFilters] = useState<TripFilters>({
    destinations: [],
    activities: [],
    duration: [],
    budget: [],
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiResponse, setAiResponse] = useState<any>(null);
  const [selectedLocation, setSelectedLocation] = useState<DestinationLocation | undefined>();

  const isRu = language === "ru";
  const currentStep = STEPS[stepIndex];

  const goTo = (next: number) => {
    setDirection(next > stepIndex ? 1 : -1);
    setStepIndex(next);
  };

  const toggleActivity = (id: string) => {
    setSelectedFilters((prev) => {
      const list = prev.activities || [];
      return {
        ...prev,
        activities: list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
      };
    });
  };

  const selectDuration = (id: string) => setSelectedFilters((p) => ({ ...p, duration: [id] }));
  const selectBudget   = (id: string) => setSelectedFilters((p) => ({ ...p, budget: [id] }));

  const canNext = () => {
    if (stepIndex === 0) return (selectedFilters.destinations?.length ?? 0) > 0;
    if (stepIndex === 1) return (selectedFilters.activities?.length ?? 0) > 0;
    if (stepIndex === 2) return (selectedFilters.duration?.length ?? 0) > 0;
    if (stepIndex === 3) return (selectedFilters.budget?.length ?? 0) > 0;
    return true;
  };

  /** Estimate total days from selected duration option. Used to seed the
   *  progress bar before the server reports total_days_planned. */
  const estimatedDays = (() => {
    const id = selectedFilters.duration?.[0];
    if (id === "weekend") return 3;
    if (id === "week") return 7;
    if (id === "twoweeks") return 14;
    if (id === "month") return 30;
    return 0;
  })();

  const handleGeneratePlan = async () => {
    try {
      setIsGenerating(true);
      setAiResponse(null);
      // Start tracking with estimated total — overlay shows immediately.
      startTracking("__pending__", estimatedDays);
      const response = await aiTripPlannerService.generateTripPlan(selectedFilters, "openai", language, selectedLocation);
      if (response.success && response.content) {
        const content = typeof response.content === 'string' ? JSON.parse(response.content) : response.content;
        if (!content?.data || !Array.isArray(content.data) || content.data.length === 0) {
          toast.error(isRu ? "AI сгенерировал пустой план. Попробуйте снова." : "AI generated an empty plan. Please try again.");
          return;
        }
        setAiResponse(content);
        if (response.tripPlanId) {
          // Re-bind tracker to the real plan id and navigate immediately —
          // overlay continues on the plan page until first batch is rendered.
          startTracking(response.tripPlanId, estimatedDays);
          const tempPlanIds = JSON.parse(localStorage.getItem('temp_plan_ids') || '[]');
          if (!tempPlanIds.includes(response.tripPlanId)) {
            tempPlanIds.push(response.tripPlanId);
            localStorage.setItem('temp_plan_ids', JSON.stringify(tempPlanIds));
          }
          navigate(`/plan/${response.tripPlanId}`);
        } else {
          toast.success(isRu ? "План создан!" : "Plan generated!");
        }
      } else {
        toast.error(response.error || (isRu ? "Ошибка генерации" : "Error generating plan"));
      }
    } catch {
      toast.error(isRu ? "Произошла ошибка" : "An error occurred");
    } finally {
      setIsGenerating(false);
    }
  };

  const renderStructuredPlan = (planData: any) => {
    if (aiTripPlannerService.isStructuredTripPlan(planData)) {
      const plan = planData;
      return (
        <div className="space-y-5">
          <div className="text-center mb-6">
            <h3 className="text-2xl font-bold text-foreground mb-2">
              {plan.title}
            </h3>
            <p className="text-muted-foreground">
              {plan.description}
            </p>
          </div>
          {plan.data.map((day: any) => (
            <div key={day.day} className="border-l-4 border-primary pl-5">
              <h4 className="font-semibold text-foreground mb-3">
                {isRu ? `День ${day.day}` : `Day ${day.day}`}
              </h4>
              <div className="space-y-3">
                {day.places.map((place: any, i: number) => (
                  <div key={i} className="bg-secondary/30 rounded-xl p-4">
                    <h5 className="font-medium text-primary">
                      {place.name}
                    </h5>
                    <p className="text-sm text-muted-foreground mt-1">
                      {place.description}
                    </p>
                    {place.address && (
                      <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                        <MapPin className="h-3 w-3" /> {place.address}
                      </p>
                    )}
                    {place.rating && (
                      <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                        <Star className="h-3 w-3 fill-yellow-400 text-yellow-400" /> {place.rating}/5
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      );
    }
    return (
      <div
        className="prose prose-slate max-w-none text-foreground"
        dangerouslySetInnerHTML={{
          __html:
            typeof planData === "string"
              ? planData.replace(/\n\n/g, "<br/><br/>").replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
              : JSON.stringify(planData, null, 2),
        }}
      />
    );
  };

  return (
    <div className="min-h-screen bg-background">
      <MainNav />

      {/* Hero */}
      <section className="relative overflow-hidden bg-foreground py-14 px-4">
        <div className="absolute inset-0 opacity-10"
          style={{ backgroundImage: "radial-gradient(circle at 30% 50%, hsl(var(--primary)) 0%, transparent 60%)" }}
        />
        <div className="container mx-auto text-center relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 bg-primary/20 text-primary text-sm font-medium px-4 py-1.5 rounded-full mb-5 border border-primary/30">
              <Sparkles className="h-4 w-4" />
              {isRu ? "AI-планировщик путешествий" : "AI-Powered Trip Planner"}
            </div>
            <h1 className="text-3xl md:text-5xl font-bold text-primary-foreground mb-3">
              {isRu ? "Создай идеальное" : "Create Your Perfect"}
            </h1>
            <h2 className="text-3xl md:text-5xl font-bold text-primary mb-4">
              {isRu ? "путешествие" : "Trip"}
            </h2>
            <p className="text-primary-foreground/70 text-base md:text-lg max-w-xl mx-auto">
              {isRu
                ? "Ответь на 4 простых вопроса, и AI создаст персональный маршрут за секунды"
                : "Answer 4 quick questions and AI will craft a personalized itinerary in seconds"}
            </p>
          </motion.div>
        </div>
      </section>

      <main className="container mx-auto px-4 py-10 max-w-2xl">
        {/* Progress bar */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-3">
            {STEPS.map((step, i) => {
              const Icon = step.icon;
              const done = i < stepIndex;
              const active = i === stepIndex;
              return (
                <button
                  key={step.id}
                  onClick={() => i < stepIndex && goTo(i)}
                  className="flex flex-col items-center gap-1 group"
                  disabled={i > stepIndex}
                >
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 border-2 ${
                      done
                        ? "bg-primary border-primary text-primary-foreground"
                        : active
                        ? "bg-primary/10 border-primary text-primary scale-110"
                        : "bg-card border-border text-muted-foreground"
                    }`}
                  >
                    {done ? <Check className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                  </div>
                  <span
                    className={`text-xs hidden sm:block font-medium transition-colors ${
                      active ? "text-primary" : done ? "text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {isRu ? step.labelRu : step.labelEn}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Progress line */}
          <div className="relative h-1.5 bg-border rounded-full mt-1">
            <motion.div
              className="absolute top-0 left-0 h-full bg-primary rounded-full"
              initial={false}
              animate={{ width: `${(stepIndex / (STEPS.length - 1)) * 100}%` }}
              transition={{ duration: 0.4, ease: "easeInOut" }}
            />
          </div>
        </div>

        {/* Step card */}
        <div className="relative overflow-hidden">
          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={stepIndex}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.3, ease: "easeInOut" }}
            >
              <div className="bg-card rounded-2xl shadow-sm border border-border p-6 md:p-8">
                {/* Step header */}
                <div className="mb-6">
                  <p className="text-xs font-medium text-primary uppercase tracking-widest mb-1">
                    {isRu ? `Шаг ${stepIndex + 1} из ${STEPS.length}` : `Step ${stepIndex + 1} of ${STEPS.length}`}
                  </p>
                  <h2 className="text-xl md:text-2xl font-bold text-foreground">
                    {stepIndex === 0 && (isRu ? "Куда едем?" : "Where to?")}
                    {stepIndex === 1 && (isRu ? "Что вас интересует?" : "What interests you?")}
                    {stepIndex === 2 && (isRu ? "Как долго?" : "How long?")}
                    {stepIndex === 3 && (isRu ? "Какой бюджет?" : "What's your budget?")}
                  </h2>
                  <p className="text-muted-foreground text-sm mt-1">
                    {stepIndex === 0 && (isRu ? "Выберите континент, страну или город" : "Select a continent, country or city")}
                    {stepIndex === 1 && (isRu ? "Выберите один или несколько интересов" : "Pick one or more activities")}
                    {stepIndex === 2 && (isRu ? "Выберите продолжительность поездки" : "Choose your trip duration")}
                    {stepIndex === 3 && (isRu ? "Выберите уровень расходов" : "Select your spending level")}
                  </p>
                </div>

                {/* Step content */}
                {stepIndex === 0 && (
                  <DynamicDestinationSelector
                    selectedDestinations={selectedFilters.destinations || []}
                    onDestinationChange={(destinations, location) => {
                      setSelectedFilters((p) => ({ ...p, destinations }));
                      if (location) setSelectedLocation(location);
                    }}
                  />
                )}

                {stepIndex === 1 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {activityOptions.map(({ id, icon: Icon, labelRu, labelEn }) => {
                      const active = selectedFilters.activities?.includes(id);
                      return (
                        <button
                          key={id}
                          onClick={() => toggleActivity(id)}
                          className={`flex flex-col items-center gap-3 p-4 rounded-xl border-2 transition-all duration-200 ${
                            active
                              ? "border-primary bg-primary/10 text-primary"
                              : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"
                          }`}
                        >
                          <Icon className="h-6 w-6" />
                          <span className="text-sm font-medium">{isRu ? labelRu : labelEn}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {stepIndex === 2 && (
                  <div className="grid grid-cols-2 gap-3">
                    {durationOptions.map(({ id, labelRu, labelEn, days }) => {
                      const active = selectedFilters.duration?.includes(id);
                      return (
                        <button
                          key={id}
                          onClick={() => selectDuration(id)}
                          className={`flex flex-col items-start p-5 rounded-xl border-2 transition-all duration-200 ${
                            active
                              ? "border-primary bg-primary/10"
                              : "border-border bg-card hover:border-primary/50"
                          }`}
                        >
                          <span className={`text-2xl font-bold mb-1 ${active ? "text-primary" : "text-foreground"}`}>
                            {days}
                          </span>
                          <span className={`text-xs ${active ? "text-primary" : "text-muted-foreground"}`}>
                            {isRu ? "дней" : "days"}
                          </span>
                          <span className={`text-sm font-medium mt-2 ${active ? "text-primary" : "text-foreground"}`}>
                            {isRu ? labelRu : labelEn}
                          </span>
                          {active && (
                            <div className="mt-2 flex items-center gap-1 text-primary text-xs">
                              <Check className="h-3 w-3" /> {isRu ? "Выбрано" : "Selected"}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {stepIndex === 3 && (
                  <div className="space-y-3">
                    {budgetOptions.map(({ id, labelRu, labelEn, desc, color }) => {
                      const active = selectedFilters.budget?.includes(id);
                      return (
                        <button
                          key={id}
                          onClick={() => selectBudget(id)}
                          className={`w-full flex items-center justify-between p-5 rounded-xl border-2 transition-all duration-200 ${
                            active
                              ? "border-primary bg-primary/10"
                              : "border-border bg-card hover:border-primary/50"
                          }`}
                        >
                          <div className="flex flex-col items-start">
                            <span className={`font-semibold text-base ${active ? "text-primary" : "text-foreground"}`}>
                              {isRu ? labelRu : labelEn}
                            </span>
                            <span className={`text-sm ${color} mt-0.5`}>{desc}</span>
                          </div>
                          <div
                            className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all ${
                              active ? "border-primary bg-primary" : "border-border"
                            }`}
                          >
                            {active && <Check className="h-3 w-3 text-primary-foreground" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Navigation buttons */}
        <div className="flex gap-3 mt-6">
          {stepIndex > 0 && (
            <Button
              variant="outline"
              onClick={() => goTo(stepIndex - 1)}
              className="flex-1 rounded-xl"
            >
              <ChevronLeft className="h-4 w-4 mr-1" />
              {isRu ? "Назад" : "Back"}
            </Button>
          )}

          {stepIndex < STEPS.length - 1 ? (
            <Button
              onClick={() => goTo(stepIndex + 1)}
              disabled={!canNext()}
              className="flex-1 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {isRu ? "Далее" : "Next"}
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          ) : (
            <Button
              onClick={handleGeneratePlan}
              disabled={isGenerating || !canNext()}
              className="flex-1 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 gap-2"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {isRu ? "Создаём план..." : "Generating..."}
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {isRu ? "Создать план" : "Generate Plan"}
                </>
              )}
            </Button>
          )}
        </div>

        {/* Full-screen loading overlay */}
        <AnimatePresence>
          {isGenerating && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="flex flex-col items-center gap-5 p-10 bg-card rounded-2xl border border-border shadow-2xl max-w-sm mx-4"
              >
                <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center">
                  <Sparkles className="h-10 w-10 text-primary animate-pulse" />
                </div>
                <div className="text-center">
                  <p className="font-semibold text-foreground text-lg">
                    {isRu ? "AI создаёт ваш маршрут..." : "AI is crafting your itinerary..."}
                  </p>
                  <p className="text-muted-foreground text-sm mt-2">
                    {isRu ? "Это может занять до минуты" : "This may take up to a minute"}
                  </p>
                </div>
                <div className="flex gap-2">
                  {[0, 1, 2].map((i) => (
                    <motion.div
                      key={i}
                      className="w-2.5 h-2.5 rounded-full bg-primary"
                      animate={{ opacity: [0.3, 1, 0.3] }}
                      transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
                    />
                  ))}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Result */}
        <AnimatePresence>
          {aiResponse && !isGenerating && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-8 bg-card rounded-2xl border border-border shadow-sm p-6 md:p-8"
            >
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Sparkles className="h-4 w-4 text-primary" />
                  </div>
                  <h3 className="font-bold text-lg text-foreground">
                    {isRu ? "Ваш план путешествия" : "Your Trip Plan"}
                  </h3>
                </div>
              </div>
              {renderStructuredPlan(aiResponse)}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};

export default AiPlanner;
