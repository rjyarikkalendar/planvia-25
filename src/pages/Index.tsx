
import { motion } from "framer-motion";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { ChevronLeft, Plus, Settings2, RefreshCw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import TripDay from "@/components/TripDay";
import { useTripPlan } from "@/hooks/useTripPlan";
import { Skeleton } from "@/components/ui/skeleton";
import { updatePlaces } from "@/components/InitializePlaces";

const DEMO_TRIP_ID = '11111111-1111-1111-1111-111111111111';

const Index = () => {
  const location = useLocation();
  const { data: tripPlan, isLoading, error } = useTripPlan(DEMO_TRIP_ID);

  // Группируем места по дням
  const eventsByDay = tripPlan?.places.reduce((acc, place) => {
    if (!acc[place.day_number]) {
      acc[place.day_number] = [];
    }
    acc[place.day_number].push({
      id: place.id,
      name: place.place.name,
      description: place.place.description || '',
      adress: place.place.address,
      images: place.place.photos || [],
      latitude: place.place.latitude,
      langitude: place.place.longitude,
    });
    return acc;
  }, {} as Record<number, any[]>) || {};

  const days = Object.keys(eventsByDay).map(Number);

  return (
    <div className="min-h-screen bg-[#D3E4FD1A]">
      <header className="sticky top-0 z-50 bg-white shadow-sm">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="text-black">
              <ChevronLeft className="h-5 w-5" />
            </Button>
            <h1 className="text-xl font-medium text-black">
              {isLoading ? <Skeleton className="h-6 w-32" /> : tripPlan?.name}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <Button 
              variant="ghost" 
              size="icon" 
              className="text-black"
              onClick={updatePlaces}
            >
              <RefreshCw className="h-5 w-5" />
            </Button>
            <Button variant="ghost" size="icon" className="text-black">
              <Settings2 className="h-5 w-5" />
            </Button>
          </div>
        </div>
        <div className="container mx-auto px-4 pb-3">
          <nav className="tabs-wrapper">
            <Link 
              to="/" 
              className={cn(
                "tab-item",
                location.pathname === "/" && "active"
              )}
            >
              <Button
                variant="link"
                className={cn(
                  "px-0 font-medium no-underline hover:no-underline",
                  location.pathname === "/" 
                    ? "text-[#FF7F51]" 
                    : "text-[#FF7F51]/30 hover:text-[#FF7F51]/50"
                )}
              >
                План
              </Button>
            </Link>
            <Link 
              to="/route" 
              className={cn(
                "tab-item ml-4",
                location.pathname === "/route" && "active"
              )}
            >
              <Button
                variant="link"
                className={cn(
                  "px-0 font-medium no-underline hover:no-underline",
                  location.pathname === "/route" 
                    ? "text-[#FF7F51]" 
                    : "text-[#FF7F51]/30 hover:text-[#FF7F51]/50"
                )}
              >
                Маршрут
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      <main className="container mx-auto px-4 py-6 space-y-6">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="space-y-3">
              <div className="flex items-center gap-2">
                <Skeleton className="h-8 w-8" />
                <Skeleton className="h-6 w-16" />
              </div>
              <div className="space-y-3">
                {Array.from({ length: 2 }).map((_, cardIndex) => (
                  <Card key={cardIndex} className="p-4">
                    <div className="flex gap-4">
                      <Skeleton className="w-20 h-20" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-5 w-3/4" />
                        <Skeleton className="h-4 w-1/2" />
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          ))
        ) : error ? (
          <Card className="p-4 text-center text-red-500">
            Произошла ошибка при загрузке данных
          </Card>
        ) : (
          <>
            {days.map((day) => (
              <TripDay 
                key={day} 
                day={{
                  dayNumber: day,
                  events: eventsByDay[day]
                }} 
              />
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
          </>
        )}
      </main>
    </div>
  );
};

export default Index;
