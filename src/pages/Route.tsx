
import { useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { ChevronLeft, ChevronUp, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";
import RouteMap from "@/components/RouteMap";
import { useTripPlan } from "@/hooks/useTripPlan";
import { Skeleton } from "@/components/ui/skeleton";

const DEMO_TRIP_ID = '11111111-1111-1111-1111-111111111111';
const SHEET_HEIGHTS = ['25vh', '50vh', '80vh'];

const RouteView = () => {
  const [selectedDay, setSelectedDay] = useState(1);
  const [routeInfo, setRouteInfo] = useState<Array<{ distance: string; duration: string }>>([]);
  const [sheetHeightIndex, setSheetHeightIndex] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const { data: tripPlan, isLoading } = useTripPlan(DEMO_TRIP_ID);

  const selectedDayPlaces = tripPlan?.places
    .filter(place => place.day_number === selectedDay)
    .map(place => ({
      lat: place.place.latitude,
      lng: place.place.longitude,
      title: place.place.name
    })) || [];

  const days = tripPlan ? [...new Set(tripPlan.places.map(p => p.day_number))].sort() : [];

  const handleSheetClick = () => {
    setSheetHeightIndex((prev) => (prev + 1) % SHEET_HEIGHTS.length);
    if (!sheetOpen) {
      setSheetOpen(true);
    }
  };

  return (
    <div className="h-screen flex flex-col">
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
          <Button variant="ghost" size="icon" className="text-black">
            <Settings2 className="h-5 w-5" />
          </Button>
        </div>
        <div className="container mx-auto px-4 pb-3">
          <nav className="tabs-wrapper">
            <Link 
              to="/" 
              className="tab-item"
            >
              <Button
                variant="link"
                className="px-0 font-medium no-underline hover:no-underline text-[#FF7F51]/30 hover:text-[#FF7F51]/50"
              >
                План
              </Button>
            </Link>
            <Link 
              to="/route" 
              className="tab-item ml-4 active"
            >
              <Button
                variant="link"
                className="px-0 font-medium no-underline hover:no-underline text-[#FF7F51]"
              >
                Маршрут
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      <div className="flex-1 relative">
        <RouteMap
          locations={selectedDayPlaces}
          selectedDay={selectedDay}
          onRouteUpdate={setRouteInfo}
        />

        <Button 
          className="fixed bottom-4 left-1/2 transform -translate-x-1/2 z-50 bg-white text-black hover:bg-gray-100 shadow-lg"
          onClick={handleSheetClick}
        >
          <ChevronUp className="h-5 w-5 mr-2" />
          Детали маршрута
        </Button>

        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetContent 
            side="bottom" 
            className="p-0 overflow-hidden"
            style={{ height: SHEET_HEIGHTS[sheetHeightIndex] }}
          >
            <div className="p-6 space-y-4 h-full overflow-auto">
              <div className="flex flex-col gap-2 px-4">
                {isLoading ? (
                  Array.from({ length: 3 }).map((_, index) => (
                    <Skeleton key={index} className="h-12 w-full" />
                  ))
                ) : (
                  days.map((day) => (
                    <Button
                      key={day}
                      variant={selectedDay === day ? "default" : "outline"}
                      className={cn(
                        "w-full h-12 text-base",
                        selectedDay === day && "bg-[#FF7F51] text-white hover:bg-[#FF7F51]/90"
                      )}
                      onClick={() => setSelectedDay(day)}
                    >
                      {String(day).padStart(2, '0')} день
                    </Button>
                  ))
                )}
              </div>

              <div className="space-y-3 mt-6">
                {isLoading ? (
                  Array.from({ length: 3 }).map((_, index) => (
                    <div key={index}>
                      <Card className="p-4">
                        <Skeleton className="h-4 w-3/4 mb-2" />
                      </Card>
                      <div className="py-2 px-4">
                        <Skeleton className="h-4 w-1/2" />
                      </div>
                    </div>
                  ))
                ) : (
                  selectedDayPlaces.map((place, index) => (
                    <div key={index}>
                      <Card className="p-4">
                        <h3 className="font-medium">{place.title}</h3>
                      </Card>
                      {index < routeInfo.length && (
                        <div className="py-2 px-4">
                          <p className="text-sm text-[#8B8B8B]">
                            {routeInfo[index].distance} • {routeInfo[index].duration}
                          </p>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </SheetContent>
        </Sheet>
      </div>
    </div>
  );
};

export default RouteView;
