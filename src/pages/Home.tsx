
import { useEffect, useRef, useState } from "react";
import BannerCarousel from "@/components/BannerCarousel";
import { motion } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
import { Sparkles, ArrowRight, Plane, Train, Hotel, ChevronRight, CarFront, Smartphone, ExternalLink } from "lucide-react";
import { hotelPartnerUrl } from "@/config/tripServices";
import plannerClip from "@/assets/service-planner.webm.asset.json";
import flightClip from "@/assets/service-flight.webm.asset.json";
import trainClip from "@/assets/service-train-moving.webm.asset.json";
import hotelClip from "@/assets/service-hotel-moving.webm.asset.json";
import carClip from "@/assets/service-car.webm.asset.json";
import esimClip from "@/assets/service-esim.webm.asset.json";
import heroClip from "@/assets/home-journey.webm.asset.json";
import heroPoster from "@/assets/home-journey-poster.jpg.asset.json";
import { Button } from "@/components/ui/button";
import MainNav from "@/components/MainNav";
import { useLanguage } from "@/i18n";
import { api } from "@/api";
import { TripPlan } from "@/hooks/useTripPlan";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { getOptimizedPhoto } from "@/lib/optimizedPhotos";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

const DESTINATION_IMAGES: Record<string, string> = {
  tokyo: "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?q=80&w=1000&auto=format&fit=crop",
  paris: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?q=80&w=1000&auto=format&fit=crop",
  bali: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?q=80&w=1000&auto=format&fit=crop",
  ny: "https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?q=80&w=1000&auto=format&fit=crop",
};

const features = [
  { icon: Sparkles, titleKey: "aiPlanner", descKey: "aiPlannerDesc", to: "/ai-planner", tone: "bg-accent text-accent-foreground", clip: plannerClip.url, color: "planner" },
  { icon: Plane, titleKey: "services.flights", descKey: "services.flightsDesc", to: "/services/flights", tone: "bg-info/10 text-info", clip: flightClip.url, color: "info" },
  { icon: Train, titleKey: "services.trains", descKey: "services.trainsDesc", to: "/services/trains", tone: "bg-success/10 text-success", clip: trainClip.url, color: "success" },
  { icon: Hotel, titleKey: "services.hotels", descKey: "services.hotelsDesc", to: hotelPartnerUrl, tone: "bg-primary/10 text-primary", external: true, clip: hotelClip.url, color: "primary" },
  { icon: CarFront, titleKey: "services.cars", descKey: "services.carsDesc", to: "/services/cars", tone: "bg-warning/10 text-warning", clip: carClip.url, color: "warning" },
  { icon: Smartphone, titleKey: "services.esim", descKey: "services.esimDesc", to: "/services/esim", tone: "bg-info/10 text-info", clip: esimClip.url, color: "info" },
];

const Home = () => {
  const { t, language, localizeContent } = useLanguage();
  const navigate = useNavigate();
  const [popularDestinations, setPopularDestinations] = useState<TripPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [visibleTiles, setVisibleTiles] = useState<Set<string>>(() => new Set());
  const serviceGridRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const [heroVisible, setHeroVisible] = useState(false);
  const ITEMS_PER_PAGE = 8;

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mobile = window.matchMedia('(max-width: 767px)');
    const update = () => { setReduceMotion(preference.matches); setIsMobile(mobile.matches); };
    update();
    preference.addEventListener('change', update);
    mobile.addEventListener('change', update);
    return () => { preference.removeEventListener('change', update); mobile.removeEventListener('change', update); };
  }, []);

  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    const observer = new IntersectionObserver(([entry]) => setHeroVisible(entry.isIntersecting), { threshold: 0.15 });
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isMobile || reduceMotion || !serviceGridRef.current) return;
    const tiles = serviceGridRef.current.querySelectorAll<HTMLElement>('[data-service-tile]');
    const observer = new IntersectionObserver(entries => {
      setVisibleTiles(current => {
        const next = new Set(current);
        entries.forEach(entry => {
          const tile = (entry.target as HTMLElement).dataset.serviceTile;
          if (tile) {
            if (entry.isIntersecting) next.add(tile);
            else next.delete(tile);
          }
        });
        return next.size === current.size && [...next].every(tile => current.has(tile)) ? current : next;
      });
    }, { threshold: 0.15 });
    tiles.forEach(tile => observer.observe(tile));
    return () => observer.disconnect();
  }, [isMobile, reduceMotion]);

  useEffect(() => {
    const fetchPopularDestinations = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await api.tripPlans.getPopularDestinations({
          page: currentPage,
          limit: ITEMS_PER_PAGE,
          lang: language
        });

        if (response.success && response.data) {
          setPopularDestinations(response.data.data);
          setTotalPages(response.data.pagination.totalPages);
        } else {
          setError(response.error || t('errorLoadingDestinations'));
          toast.error(response.error || t('errorLoadingDestinations'));
        }
      } catch (err) {
        console.error('Error fetching popular destinations:', err);
        setError(t('errorLoadingDestinations'));
        toast.error(t('errorLoadingDestinations'));
      } finally {
        setIsLoading(false);
      }
    };

    fetchPopularDestinations();
  }, [t, currentPage, language]);

  const renderPaginationItems = () => {
    const items = [];
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= currentPage - 1 && i <= currentPage + 1)) {
        items.push(
          <PaginationItem key={i}>
            <PaginationLink onClick={() => setCurrentPage(i)} isActive={currentPage === i}>
              {i}
            </PaginationLink>
          </PaginationItem>
        );
      } else if (i === currentPage - 2 || i === currentPage + 2) {
        items.push(
          <PaginationItem key={i}>
            <PaginationEllipsis />
          </PaginationItem>
        );
      }
    }
    return items;
  };

  return (
    <div className="min-h-screen bg-background">
      <MainNav />

      {/* HERO SECTION */}
      <section data-analytics-area="home.hero" ref={heroRef} className="relative h-[520px] flex items-stretch justify-center overflow-hidden">
        <img
          src={`https://goplanvia.com${heroPoster.url}`}
          alt="Жёлтый автомобиль едет по дороге среди скал"
          className="absolute inset-0 w-full h-full object-cover"
        />
        {heroVisible && !reduceMotion && (
          <video
            src={`https://goplanvia.com${heroClip.url}`}
            poster={`https://goplanvia.com${heroPoster.url}`}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/55 to-black/75" />
        <div className="hero-bottom-shade" />

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="relative z-10 flex h-full flex-col items-center text-center px-4 max-w-4xl mx-auto pt-10 max-md:pt-14"
        >
          <h1 className="text-3xl sm:text-5xl md:text-6xl font-bold text-white mb-4 leading-tight">
            {t('home.heroTitle1')} {t('home.heroTitle2')}
          </h1>

          <p className="text-[hsl(var(--hero-subtitle))] text-base sm:text-lg md:text-xl font-medium max-w-3xl mx-auto mt-2 sm:mt-6">
            {t('home.heroSubtitle')}
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center mt-auto pb-6 max-md:pb-4 w-full">
            <Button
              data-analytics-id="home.hero.cta" onClick={() => navigate("/ai-planner")}
              className="rounded-full bg-[hsl(var(--hero-cta))] text-[hsl(var(--hero-cta-foreground))] hover:bg-[hsl(var(--hero-cta))] hero-cta-glow px-12 sm:px-16 py-7 h-auto text-lg gap-2.5 font-display tracking-wide"
            >
              <Sparkles className="h-6 w-6" />
              {t('createPlanWithAI')}
            </Button>
          </div>
        </motion.div>
      </section>

      {/* FEATURES SECTION */}
      <motion.section
        data-analytics-area="home.services"
        className="bg-secondary/40 py-10"
        initial={{ opacity: 0, y: 60, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
      >
        <div className="container mx-auto px-4">
          <div className="text-center mb-6">
            <h2 className="text-2xl font-bold text-foreground">{t('home.featuresTitle')}</h2>
            <p className="text-muted-foreground mt-1.5 text-sm">{t('home.featuresSubtitle')}</p>
          </div>

          <div ref={serviceGridRef} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4" aria-label={t('home.featuresTitle')}>
            {features.map(({ icon: Icon, titleKey, descKey, to, tone, external, clip, color }, i) => {
              const eager = i < Math.ceil(features.length / 2);
              const playing = !reduceMotion && (!isMobile || eager || visibleTiles.has(to));
              const content = <>
                {playing && <video key={clip} src={`https://goplanvia.com${clip}`} autoPlay muted loop playsInline preload="auto" onLoadedMetadata={event => { event.currentTarget.playbackRate = isMobile && !eager ? 0.8 : 1; }} aria-hidden="true" className="service-tile-video absolute inset-0 h-full w-full object-cover pointer-events-none" />}
                <span className="service-tile-tint absolute inset-0 pointer-events-none" aria-hidden="true" />
                <div className="relative z-10 w-12 h-12 rounded-md bg-card/80 flex items-center justify-center shrink-0"><Icon className="h-6 w-6" /></div>
                <div className="relative z-10 mt-auto w-full pr-5"><h3 className="service-tile-title font-semibold text-base text-foreground leading-tight break-words">{t(titleKey)}</h3><p className="service-tile-description mt-1 text-xs opacity-80 leading-snug break-words">{t(descKey)}</p></div>
                <span className="absolute z-10 bottom-3 right-3 grid place-items-center h-6 w-6 rounded-full bg-card/90" aria-hidden="true">{external ? <ExternalLink size={13} /> : <ChevronRight size={14} />}</span>
              </>;
              const className = `service-tile service-tile-${color} ${playing && isMobile ? 'is-playing' : ''} relative flex flex-col aspect-square overflow-hidden rounded-lg p-4 transition-transform hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${tone}`;
              const analyticsId = `home.service.${titleKey === 'aiPlanner' ? 'planner' : titleKey.split('.')[1]}`;
              const inner = external ? <a data-analytics-id={analyticsId} href={to} target="_blank" rel="noopener noreferrer" className={className}>{content}</a> : <Link data-analytics-id={analyticsId} to={to} className={className}>{content}</Link>;
              return (
                <motion.div
                  key={to}
                  data-service-tile={to}
                  initial={{ opacity: 0, y: 30 }}
                  {...(eager
                    ? { animate: { opacity: 1, y: 0 } }
                    : { whileInView: { opacity: 1, y: 0 }, viewport: { once: true } })}
                  transition={{ duration: 0.45, delay: i * 0.07, ease: "easeOut" }}
                >
                  {inner}
                </motion.div>
              );
            })}
          </div>
        </div>
      </motion.section>

      {/* POPULAR DESTINATIONS */}
      <section className="relative z-10 container mx-auto px-4 py-8 pb-16 bg-background rounded-b-3xl shadow-[0_20px_40px_-20px_hsl(var(--foreground)/0.25)]">
        <div className="flex items-end justify-between mb-6 gap-4">
          <div>
            <h2 className="text-2xl font-bold text-foreground">{t('home.popularPlansTitle')}</h2>
            <p className="text-muted-foreground mt-1 text-sm">{t('home.trendingSubtitle')}</p>
          </div>
          <Button asChild variant="ghost" size="sm" className="text-primary hover:text-primary hover:bg-primary/10 shrink-0">
            <Link to="/plans">{t('home.viewAll')} <ArrowRight className="h-4 w-4 ml-1" /></Link>
          </Button>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {[...Array(8)].map((_, i) => (
              <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />
            ))}
          </div>
        ) : error ? (
          <div className="text-center py-8 text-destructive">
            <p>{error}</p>
            <Button onClick={() => window.location.reload()} variant="outline" className="mt-4">
              {t('tryAgain')}
            </Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {popularDestinations.map((destination, index) => {
                const localizedDestination = localizeContent(destination);
                const destinationImage = destination.cover_photo || destination.photos?.[0]
                  || DESTINATION_IMAGES[destination.id] 
                  || "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800";

                return (
                  <motion.div
                    key={destination.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: index * 0.05 }}
                  >
                    <Link
                      to={`/plan/${destination.id}`}
                      className="group block relative aspect-[3/4] rounded-2xl overflow-hidden shadow-md hover:shadow-xl transition-shadow"
                    >
                      <img
                        src={getOptimizedPhoto(destinationImage)}
                        alt={localizedDestination?.name || destination.name}
                        onError={event => {
                          if (event.currentTarget.getAttribute('src') !== destinationImage) {
                            event.currentTarget.src = destinationImage;
                          }
                        }}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                      {destination.total_days_planned != null && (
                        <div className="absolute top-2 right-2 bg-background/90 backdrop-blur text-foreground text-xs font-semibold rounded-full px-2.5 py-1 shadow-sm">
                          {destination.total_days_planned} {destination.total_days_planned === 1 ? t('day') : t('days_plural')}
                        </div>
                      )}
                      <div className="absolute bottom-0 left-0 right-0 p-4">
                        <p className="text-white font-semibold text-lg leading-tight">
                          {localizedDestination?.name || destination.name}
                        </p>
                      </div>
                    </Link>
                  </motion.div>
                );
              })}
            </div>

            {totalPages > 1 && (
              <div className="mt-8">
                <Pagination>
                  <PaginationContent>
                    <PaginationItem>
                      <PaginationPrevious
                        onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                        className={currentPage === 1 ? 'pointer-events-none opacity-50' : ''}
                      />
                    </PaginationItem>
                    {renderPaginationItems()}
                    <PaginationItem>
                      <PaginationNext
                        onClick={() => setCurrentPage((prev) => Math.min(prev + 1, totalPages))}
                        className={currentPage === totalPages ? 'pointer-events-none opacity-50' : ''}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
              </div>
            )}
          </>
        )}
      </section>

      {/* BANNER CAROUSEL — сплошная лента во всю ширину, лежит под слоем карточек планов */}
      <section className="relative z-0 -mt-14 bg-secondary/40">
        <BannerCarousel />
      </section>


      {/* FOOTER */}
      <footer className="border-t border-border bg-background">
        <div className="container mx-auto px-4 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <div>© {new Date().getFullYear()} PlanVIA</div>
          <nav className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link to="/blog" className="hover:text-foreground transition-colors">Blog</Link>
            <Link to="/about" className="hover:text-foreground transition-colors">
              {language === 'ru' ? 'О нас' : language === 'es' ? 'Sobre nosotros' : 'About us'}
            </Link>
            <a
              href="mailto:info@yourplanvia.com?subject=Planvia%20Support"
              className="hover:text-foreground transition-colors"
            >
              {language === 'ru' ? 'Поддержка' : language === 'es' ? 'Soporte' : 'Support'}
            </a>
            <Link to="/legal/terms" className="hover:text-foreground transition-colors">
              {language === 'ru' ? 'Условия' : language === 'es' ? 'Términos' : 'Terms'}
            </Link>
            <Link to="/legal/privacy" className="hover:text-foreground transition-colors">
              {language === 'ru' ? 'Конфиденциальность' : language === 'es' ? 'Privacidad' : 'Privacy'}
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
};

export default Home;
