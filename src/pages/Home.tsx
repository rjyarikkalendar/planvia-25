
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Map } from "lucide-react";
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import DestinationCard from "@/components/DestinationCard";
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

const Home = () => {
  const { t, language, localizeContent } = useLanguage();
  const [popularDestinations, setPopularDestinations] = useState<TripPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const ITEMS_PER_PAGE = 8;

  // Получение списка популярных направлений
  useEffect(() => {
    const fetchPopularDestinations = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const response = await api.tripPlans.getPopularDestinations({
          page: currentPage,
          limit: ITEMS_PER_PAGE,
          orderBy: 'created_at',
          orderDirection: 'desc',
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

  // Генерация элементов пагинации
  const renderPaginationItems = () => {
    const items = [];
    for (let i = 1; i <= totalPages; i++) {
      if (
        i === 1 ||
        i === totalPages ||
        (i >= currentPage - 1 && i <= currentPage + 1)
      ) {
        items.push(
          <PaginationItem key={i}>
            <PaginationLink
              onClick={() => setCurrentPage(i)}
              isActive={currentPage === i}
            >
              {i}
            </PaginationLink>
          </PaginationItem>
        );
      } else if (
        i === currentPage - 2 ||
        i === currentPage + 2
      ) {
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
    <div className="min-h-screen bg-[#D3E4FD1A]">
      <Header 
        showBackButton={false} 
        showTabs={false}
      />

      <main className="container mx-auto px-4 py-6 space-y-8">
        {/* Banner */}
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

        {/* Action Button */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="flex justify-center"
        >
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

        {/* Popular Destinations Grid */}
        <div className="pt-4">
          <h2 className="text-2xl font-medium text-black mb-6">{t('popularDestinations')}</h2>
          
          {isLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {[...Array(8)].map((_, i) => (
                <Skeleton key={i} className="aspect-square rounded-lg" />
              ))}
            </div>
          ) : error ? (
            <div className="text-center py-8 text-red-500">
              <p>{error}</p>
              <Button 
                onClick={() => window.location.reload()} 
                variant="outline" 
                className="mt-4"
              >
                {t('tryAgain')}
              </Button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {popularDestinations.map((destination, index) => {
                  // Apply localization to the destination to get translated name
                  const localizedDestination = localizeContent(destination);
                  
                  // Get the first place's first photo or use a default image
                  const firstPlacePhoto = destination.places?.[0]?.place?.photos?.[0];
                  const defaultImage = "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800";
                  
                  return (
                    <DestinationCard
                      key={destination.id}
                      id={destination.id}
                      name={localizedDestination?.name || destination.name}
                      image={firstPlacePhoto || defaultImage}
                      delay={index}
                    />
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
        </div>
      </main>
    </div>
  );
};

export default Home;
