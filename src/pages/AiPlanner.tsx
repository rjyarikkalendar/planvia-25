import { useEffect, useRef, useState } from "react";
import firstJourneyVideo from "@/assets/planner-video-1.webm.asset.json";
import secondJourneyVideo from "@/assets/planner-video-2.webm.asset.json";
import { DestinationCombobox, DestinationLocation } from "@/components/DestinationCombobox";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import MainNav from "@/components/MainNav";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { useLanguage } from "@/i18n";
import { TripFilters, aiTripPlannerService } from "@/services/aiTripPlannerService";
import { toast } from "sonner";
import { useGenerationProgress } from "@/contexts/GenerationProgressContext";
import { GenerationOverlay } from "@/components/GenerationOverlay";
import { beginTripCreation, rememberTripCreation } from "@/lib/funnelAnalytics";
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
  { id: "destinations", icon: MapPin, labelRu: "Направление",  labelEn: "Destination", labelEs: "Destino", labelDe: "Reiseziel" },
  { id: "activities",   icon: Compass, labelRu: "Активности",  labelEn: "Activities",  labelEs: "Actividades", labelDe: "Aktivitäten" },
  { id: "duration",     icon: Clock,   labelRu: "Длительность", labelEn: "Duration",    labelEs: "Duración", labelDe: "Dauer" },
  { id: "budget",       icon: Wallet,  labelRu: "Бюджет",       labelEn: "Budget",      labelEs: "Presupuesto", labelDe: "Budget" },
];

const activityOptions = [
  { id: "beach",         icon: Waves,           labelRu: "Пляж",                  labelEn: "Beach",         labelEs: "Playa", labelDe: "Strand" },
  { id: "culture",       icon: Landmark,        labelRu: "Культура",              labelEn: "Culture",       labelEs: "Cultura", labelDe: "Kultur" },
  { id: "nature",        icon: Mountain,        labelRu: "Природа",               labelEn: "Nature",        labelEs: "Naturaleza", labelDe: "Natur" },
  { id: "food",          icon: UtensilsCrossed, labelRu: "Кухня",                 labelEn: "Food & Drink",  labelEs: "Gastronomía", labelDe: "Essen & Trinken" },
  { id: "adventure",     icon: Zap,             labelRu: "Приключения",           labelEn: "Adventure",     labelEs: "Aventura", labelDe: "Abenteuer" },
  { id: "entertainment", icon: Music,           labelRu: "Индустрия развлечений", labelEn: "Entertainment", labelEs: "Entretenimiento", labelDe: "Unterhaltung" },
];

const budgetOptions = [
  { id: "budget",    labelRu: "Бюджетно",    labelEn: "Budget",    labelEs: "Económico", labelDe: "Günstig", desc: "< $50/day",   color: "text-emerald-600" },
  { id: "midrange",  labelRu: "Средний",     labelEn: "Mid-range", labelEs: "Medio", labelDe: "Mittelklasse", desc: "$50–150/day", color: "text-blue-600" },
  { id: "luxury",    labelRu: "Люкс",        labelEn: "Luxury",    labelEs: "Lujo", labelDe: "Luxus", desc: "$150+/day", color: "text-amber-600" },
];

const pickLabel = (lang: string, item: { labelRu: string; labelEn: string; labelEs?: string; labelDe?: string }) =>
  lang === "ru" ? item.labelRu : lang === "es" ? (item.labelEs || item.labelEn) : lang === 'de' ? (item.labelDe || item.labelEn) : item.labelEn;

const slideVariants = {
  enter: (dir: number) => ({ x: dir > 0 ? 60 : -60, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit:  (dir: number) => ({ x: dir > 0 ? -60 : 60, opacity: 0 }),
};

const plannerVideos = [firstJourneyVideo.url, secondJourneyVideo.url].map(url => `https://yourplanvia.com${url}`);

const AiPlanner = () => {
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const { startTracking, stopTracking } = useGenerationProgress();

  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [selectedFilters, setSelectedFilters] = useState<TripFilters>({
    destinations: [],
    activities: [],
    duration: ["7"],
    budget: [],
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [aiResponse, setAiResponse] = useState<any>(null);
  const [selectedLocation, setSelectedLocation] = useState<DestinationLocation | undefined>();
  const [videoIndex, setVideoIndex] = useState(0);
  const [videoFailed, setVideoFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const glassRef = useRef<HTMLDivElement>(null);
  const [limitModal, setLimitModal] = useState<{ open: boolean; tier: string; reason?: string }>({ open: false, tier: "anon" });

  const isRu = language === "ru";
  const isEs = language === "es";
  const de: Record<string, string> = {
    'AI-Powered Planner': 'KI-Reiseplaner', 'Create your perfect ': 'Plane deine perfekte ', trip: 'Reise',
    '4 quick steps — AI crafts your itinerary in seconds': '4 kurze Schritte – die KI plant deine Route in Sekunden',
    'Where to?': 'Wohin geht’s?', 'What interests you?': 'Was interessiert dich?', 'How long?': 'Wie lange?', "What's your budget?": 'Wie hoch ist dein Budget?',
    'Choose one or more cities or countries — search or use the map': 'Wähle eine oder mehrere Städte oder Länder – per Suche oder Karte',
    'Pick one or more activities': 'Wähle eine oder mehrere Aktivitäten', 'Choose your trip duration': 'Wähle deine Reisedauer',
    'Select your spending level': 'Wähle dein Budget', Back: 'Zurück', Next: 'Weiter', Generating: 'Wird erstellt …',
    'Generate Plan': 'Plan erstellen', 'Your Trip Plan': 'Dein Reiseplan', 'Plan limit reached': 'Planlimit erreicht',
    'Without an account you can create 1 plan. Sign in to create up to 5 for free.': 'Ohne Konto kannst du einen Plan erstellen. Melde dich an, um bis zu fünf Pläne kostenlos zu erstellen.',
    "You've reached the 5 free plans limit. Subscribe to Planvia Plus — 10€ for 2 months — for unlimited plans.": 'Du hast das Limit von fünf kostenlosen Plänen erreicht. Mit Planvia Plus für 10 € pro zwei Monate kannst du unbegrenzt planen.',
    Close: 'Schließen', 'Sign in': 'Anmelden', Subscribe: 'Abonnieren',
  };
  const tr = (english: string) => language === 'de' ? (de[english] || english) : english;
  const currentStep = STEPS[stepIndex];

  useEffect(() => {
    const fontLink = document.createElement("link");
    fontLink.rel = "stylesheet";
    fontLink.href = "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&display=swap";
    document.head.appendChild(fontLink);
    return () => fontLink.remove();
  }, []);

  // Bring the active question into view on entry, without yanking a
  // user who has already scrolled (e.g. back-navigation restore).
  useEffect(() => {
    const timer = setTimeout(() => {
      if (window.scrollY > 40) return;
      const el = glassRef.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY - 88;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: Math.max(0, top), behavior: reduced ? "auto" : "smooth" });
    }, 450);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = 0.75;
    video.play().catch(() => { /* Autoplay may be restricted by the browser. */ });
  }, [videoIndex]);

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

  const selectDuration = (days: number) => setSelectedFilters((p) => ({ ...p, duration: [String(days)] }));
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
    return Number(selectedFilters.duration?.[0] || 7);
  })();

  const handleGeneratePlan = async () => {
    if (isGenerating || !canNext()) return;
    const trackedAttempt = beginTripCreation();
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
          if (trackedAttempt) rememberTripCreation(response.tripPlanId);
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
          toast.success(isRu ? "План создан!" : isEs ? "¡Plan creado!" : "Plan generated!");
        }
      } else {
        // Stop polling __pending__ on failure
        stopTracking();
        if (response.error === "plan_limit_reached" && response.limit) {
          setLimitModal({ open: true, tier: response.limit.tier, reason: response.limit.reason });
        } else {
          toast.error(response.error || (isRu ? "Ошибка генерации" : isEs ? "Error al generar" : "Error generating plan"));
        }
      }
    } catch {
      stopTracking();
      toast.error(isRu ? "Произошла ошибка" : isEs ? "Ocurrió un error" : "An error occurred");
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
    <div className="trip-planner min-h-screen bg-background">
      <MainNav />

      {/* Video occupies the top band; steps overlap its lower edge. */}
      <section className="relative mt-8 sm:mt-10 h-[340px] sm:h-[430px] lg:h-[500px] overflow-hidden bg-foreground">
        <video
          ref={videoRef}
          key={videoIndex}
          src={plannerVideos[videoIndex]}
          autoPlay
          muted
          playsInline
          onEnded={() => setVideoIndex((current) => (current + 1) % plannerVideos.length)}
          onError={() => setVideoFailed(true)}
          className={`absolute inset-0 w-full h-full object-cover ${videoFailed ? "hidden" : ""}`}
        />
        <div className="planner-video-shade absolute inset-0" />
        <div className="planner-heading-wash absolute inset-y-0 left-0 w-full sm:w-4/5 lg:w-3/5" />
        <div className="container mx-auto relative z-10 px-5 pt-12 sm:pt-16 lg:pt-20">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="max-w-2xl"
          >
            <div className="inline-flex items-center gap-2 bg-primary text-primary-foreground text-xs font-medium px-3 py-1 rounded-md mb-3">
              <Sparkles className="h-3.5 w-3.5" />
              {isRu ? "AI-планировщик" : tr("AI-Powered Planner")}
            </div>
            <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold text-primary-foreground leading-tight max-w-xl">
              {isRu ? "Создай идеальное " : tr("Create your perfect ")}
              <span className="text-primary">{isRu ? "путешествие" : tr("trip")}</span>
            </h1>
            <p className="text-primary-foreground/90 text-sm md:text-lg mt-4">
              {isRu
                ? "4 простых шага — и AI соберёт маршрут за секунды"
                : tr("4 quick steps — AI crafts your itinerary in seconds")}
            </p>
          </motion.div>
        </div>
      </section>

      <main className="container mx-auto relative z-20 max-w-5xl px-4 pb-14 -mt-20 sm:-mt-24">
        {/* Progress bar */}
        <div ref={glassRef} className="planner-glass rounded-md border border-border/70 px-3 py-4 sm:px-10 sm:py-6 mb-8 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-1 sm:gap-4 mb-3">
            {STEPS.map((step, i) => {
              const Icon = step.icon;
              const done = i < stepIndex;
              const active = i === stepIndex;
              return (
                <Button
                  type="button"
                  variant="ghost"
                  key={step.id}
                  onClick={() => i < stepIndex && goTo(i)}
                  className="flex h-auto min-w-0 flex-1 flex-col items-center gap-2 px-0 py-1"
                  disabled={i > stepIndex}
                >
                  <div
                    className={`w-10 h-10 sm:w-14 sm:h-14 rounded-md flex items-center justify-center transition-all duration-300 border-2 ${
                      done
                        ? "bg-primary border-primary text-primary-foreground"
                        : active
                        ? "bg-primary/10 border-primary text-primary scale-110"
                         : "bg-muted border-border text-muted-foreground"
                    }`}
                  >
                    {done ? <Check className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                  </div>
                  <span
                    className={`text-[10px] sm:text-sm whitespace-normal text-center font-semibold transition-colors ${
                      active ? "text-primary" : done ? "text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {pickLabel(language, step)}
                  </span>
                </Button>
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

        {/* One distinct surface contains the active question and its action. */}
        <div className="relative mx-auto max-w-4xl rounded-md border border-primary/35 bg-card px-4 py-5 shadow-sm sm:px-8 sm:py-7">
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
              <div className="py-1 sm:py-2">
                {/* Step header */}
                  <div className="mb-6">
                  <p className="text-xs font-medium text-primary uppercase tracking-widest mb-1">
                    {isRu ? `Шаг ${stepIndex + 1} из ${STEPS.length}` : isEs ? `Paso ${stepIndex + 1} de ${STEPS.length}` : language === 'de' ? `Schritt ${stepIndex + 1} von ${STEPS.length}` : `Step ${stepIndex + 1} of ${STEPS.length}`}
                  </p>
                  <h2 className="text-xl md:text-2xl font-bold text-foreground">
                    {stepIndex === 0 && (isRu ? "Куда едем?" : isEs ? "¿A dónde vamos?" : tr("Where to?"))}
                    {stepIndex === 1 && (isRu ? "Что вас интересует?" : isEs ? "¿Qué te interesa?" : tr("What interests you?"))}
                    {stepIndex === 2 && (isRu ? "Как долго?" : isEs ? "¿Cuánto tiempo?" : tr("How long?"))}
                    {stepIndex === 3 && (isRu ? "Какой бюджет?" : isEs ? "¿Cuál es tu presupuesto?" : tr("What's your budget?"))}
                  </h2>
                    <p className="text-muted-foreground text-sm mt-1">
                     {stepIndex === 0 && (isRu ? "Выберите один или несколько городов или стран — в поиске или на карте" : isEs ? "Elige una o varias ciudades o países — busca o usa el mapa" : tr("Choose one or more cities or countries — search or use the map"))}
                    {stepIndex === 1 && (isRu ? "Выберите один или несколько интересов" : isEs ? "Elige una o más actividades" : tr("Pick one or more activities"))}
                    {stepIndex === 2 && (isRu ? "Выберите продолжительность поездки" : isEs ? "Elige la duración del viaje" : tr("Choose your trip duration"))}
                    {stepIndex === 3 && (isRu ? "Выберите уровень расходов" : isEs ? "Selecciona tu nivel de gasto" : tr("Select your spending level"))}
                  </p>
                </div>

                {/* Step content */}
                {stepIndex === 0 && (
                  <DestinationCombobox
                    selectedDestinations={selectedFilters.destinations || []}
                    onDestinationChange={(destinations, location) => {
                      setSelectedFilters((p) => ({ ...p, destinations }));
                       setSelectedLocation(location);
                    }}
                  />
                )}

                {stepIndex === 1 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {activityOptions.map((opt) => {
                      const { id, icon: Icon } = opt;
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
                          <span className="text-sm font-medium">{pickLabel(language, opt)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {stepIndex === 2 && (
                  <div className="px-2 py-8">
                    <div className="text-center mb-8" aria-live="polite"><span className="text-5xl font-bold text-primary">{estimatedDays}</span><span className="ml-2 text-muted-foreground">{t('services.days')}</span></div>
                    <Slider aria-label={t('services.days')} value={[estimatedDays]} onValueChange={([days]) => selectDuration(days)} min={2} max={30} step={1} />
                    <div className="flex justify-between mt-3 text-sm text-muted-foreground"><span>2</span><span>30</span></div>
                  </div>
                )}

                {stepIndex === 3 && (
                  <div className="space-y-3">
                    {budgetOptions.map((opt) => {
                      const { id, desc, color } = opt;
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
                              {pickLabel(language, opt)}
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
          {/* Navigation buttons — bottom right */}
          <div className="flex justify-between items-center gap-3 mt-6 border-t border-border pt-5">
          {stepIndex > 0 ? (
            <Button
              variant="ghost"
              onClick={() => goTo(stepIndex - 1)}
              className="rounded-xl text-muted-foreground hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4 mr-1" />
              {isRu ? "Назад" : isEs ? "Atrás" : tr("Back")}
            </Button>
          ) : (
            <span />
          )}

          {stepIndex < STEPS.length - 1 ? (
            <Button
              onClick={() => goTo(stepIndex + 1)}
              disabled={!canNext()}
              size="lg"
              className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 px-6 sm:px-8 shadow-md"
            >
              {isRu ? "Далее" : isEs ? "Siguiente" : tr("Next")}
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          ) : (
            <Button
              onClick={handleGeneratePlan}
              disabled={isGenerating || !canNext()}
              size="lg"
              className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 gap-2 px-6 sm:px-8 shadow-md"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {isRu ? "Создаём план..." : isEs ? "Creando plan..." : tr("Generating")}
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {isRu ? "Создать план" : isEs ? "Crear plan" : tr("Generate Plan")}
                </>
              )}
            </Button>
          )}
          </div>
        </div>

        {/* Full-screen loading overlay (rotating phrases + day progress) */}
        <GenerationOverlay visible={isGenerating} />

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
                    {isRu ? "Ваш план путешествия" : isEs ? "Tu plan de viaje" : tr("Your Trip Plan")}
                  </h3>
                </div>
              </div>
              {renderStructuredPlan(aiResponse)}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Plan limit modal */}
      {limitModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setLimitModal({ ...limitModal, open: false })}>
          <div className="bg-card rounded-2xl border border-border shadow-xl max-w-md w-full p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-bold text-foreground">
              {isRu ? "Лимит планов исчерпан" : isEs ? "Límite de planes alcanzado" : tr("Plan limit reached")}
            </h3>
            <p className="text-sm text-muted-foreground">
              {limitModal.tier === "anon"
                ? (isRu ? "Без аккаунта можно создать только 1 план. Войдите, чтобы создать ещё до 5 бесплатно."
                  : isEs ? "Sin cuenta puedes crear 1 plan. Inicia sesión para crear hasta 5 gratis."
                  : tr("Without an account you can create 1 plan. Sign in to create up to 5 for free."))
                : (isRu ? "Вы достигли лимита 5 бесплатных планов. Оформите подписку Planvia Plus — 10€ за 2 месяца — для безлимитного создания."
                  : isEs ? "Has alcanzado el límite de 5 planes gratis. Suscríbete a Planvia Plus — 10€ por 2 meses — para crear sin límite."
                  : tr("You've reached the 5 free plans limit. Subscribe to Planvia Plus — 10€ for 2 months — for unlimited plans."))}
            </p>
            <div className="flex gap-2 pt-2">
              <Button variant="outline" className="flex-1" onClick={() => setLimitModal({ ...limitModal, open: false })}>
                {isRu ? "Закрыть" : isEs ? "Cerrar" : tr("Close")}
              </Button>
              {limitModal.tier === "anon" ? (
                <Button className="flex-1" onClick={() => navigate("/auth")}>
                  {isRu ? "Войти" : isEs ? "Iniciar sesión" : tr("Sign in")}
                </Button>
              ) : (
                <Button className="flex-1" onClick={() => navigate("/subscription")}>
                  {isRu ? "Оформить подписку" : isEs ? "Suscribirse" : tr("Subscribe")}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AiPlanner;
