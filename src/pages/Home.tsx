
import { useEffect, useState } from "react";
import BannerCarousel from "@/components/BannerCarousel";
import { motion } from "framer-motion";
import { Link, useNavigate } from "react-router-dom";
import { Sparkles, ArrowRight, Plane, Train, Hotel, ChevronRight, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import MainNav from "@/components/MainNav";
import { useLanguage } from "@/i18n";
import { api } from "@/api";
import { TripPlan } from "@/hooks/useTripPlan";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";

const HERO_IMAGE = "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?q=80&w=2000&auto=format&fit=crop";

const DESTINATION_IMAGES: Record<string, string> = {
  tokyo: "https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?q=80&w=1000&auto=format&fit=crop",
  paris: "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?q=80&w=1000&auto=format&fit=crop",
  bali: "https://images.unsplash.com/photo-1537996194471-e657df975ab4?q=80&w=1000&auto=format&fit=crop",
  ny: "https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?q=80&w=1000&auto=format&fit=crop",
};

const features = [
  {
    icon: Sparkles,
    titleKey: "aiPlanner",
    descKey: "aiPlannerDesc",
    defaultTitle: "AI Trip Planner",
    defaultDesc: "Generate a personalized itinerary in seconds with AI",
    to: "/ai-planner",
  },
  {
    icon: Plane,
    titleKey: "bookTrip",
    descKey: "bookTripDesc",
    defaultTitle: "Book Flights & Trains",
    defaultDesc: "Find and book the best routes for your journey",
    to: "/booking",
  },
  {
    icon: Hotel,
    titleKey: "cashback",
    descKey: "cashbackDesc",
    defaultTitle: "Cashback & Rewards",
    defaultDesc: "Earn rewards on every booking you make",
    to: "/cashback",
  },
];

const Home = () => {
  const { t, language, localizeContent } = useLanguage();
  const navigate = useNavigate();
  const [popularDestinations, setPopularDestinations] = useState<TripPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const ITEMS_PER_PAGE = 8;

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
      <section className="relative h-[520px] flex items-center justify-center overflow-hidden">
        <img
          src={HERO_IMAGE}
          alt="Travel hero"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-black/50" />

        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="relative z-10 text-center px-4 max-w-3xl mx-auto"
        >
          <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-sm text-white text-sm font-medium px-4 py-1.5 rounded-full mb-5 border border-white/30">
            <Sparkles className="h-4 w-4" />
            AI-Powered Travel Planning
          </div>

          <h1 className="text-4xl md:text-6xl font-bold text-white mb-3 leading-tight">
            Discover Your Next
          </h1>
          <h1 className="text-4xl md:text-6xl font-bold text-primary mb-6 leading-tight">
            Perfect Adventure
          </h1>

          <p className="text-white/80 text-lg mb-8 max-w-xl mx-auto">
            Experience the perfect blend of tradition and modernity. Let AI build your dream itinerary in seconds.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button
              size="lg"
              onClick={() => navigate("/ai-planner")}
              className="rounded-full bg-primary text-primary-foreground hover:bg-primary/90 px-8 gap-2"
            >
              <Sparkles className="h-5 w-5" />
              Create Plan with AI
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => navigate("/booking")}
              className="rounded-full bg-white text-foreground hover:bg-white/90 border-white px-8"
            >
              Book Flights &amp; Hotels
            </Button>
          </div>
        </motion.div>
      </section>

      {/* POPULAR DESTINATIONS */}
      <section className="container mx-auto px-4 py-14">
        <div className="flex items-end justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold text-foreground">{t('popularDestinations') || 'Popular Destinations'}</h2>
            <p className="text-muted-foreground mt-1">Trending places travelers are exploring right now</p>
          </div>
          <button className="flex items-center gap-1 text-primary text-sm font-medium hover:underline">
            View all <ArrowRight className="h-4 w-4" />
          </button>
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
                        src={destinationImage}
                        alt={localizedDestination?.name || destination.name}
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                      <div className="absolute bottom-0 left-0 right-0 p-4">
                        <p className="text-white font-semibold text-base leading-tight">
                          {localizedDestination?.name || destination.name}
                        </p>
                        <div className="flex items-center gap-1 mt-1">
                          <Star className="h-3 w-3 text-yellow-400 fill-yellow-400" />
                          <span className="text-white/80 text-xs">4.8</span>
                        </div>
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

      {/* FEATURES SECTION */}
      <section className="bg-secondary/40 py-14">
        <div className="container mx-auto px-4">
          <div className="text-center mb-10">
            <h2 className="text-2xl font-bold text-foreground">Everything you need for your trip</h2>
            <p className="text-muted-foreground mt-2">From inspiration to booking and earning rewards, we've got you covered.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {features.map(({ icon: Icon, defaultTitle, defaultDesc, to }, i) => (
              <motion.div
                key={to}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4, delay: i * 0.1 }}
              >
                <Link
                  to={to}
                  className="block bg-white rounded-2xl p-6 shadow-sm hover:shadow-md transition-shadow group"
                >
                  <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mb-4 group-hover:bg-primary/20 transition-colors">
                    <Icon className="h-6 w-6 text-primary" />
                  </div>
                  <h3 className="font-semibold text-foreground text-lg mb-2">{defaultTitle}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">{defaultDesc}</p>
                  <div className="flex items-center gap-1 text-primary text-sm font-medium mt-4">
                    Learn more <ChevronRight className="h-4 w-4" />
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* BANNER CAROUSEL */}
      <section className="container mx-auto px-4 py-10">
        <BannerCarousel />
      </section>
    </div>
  );
};

export default Home;
