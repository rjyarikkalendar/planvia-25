
import { useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { ChevronLeft, ChevronUp, Settings2, Car, Bike, PersonStanding } from "lucide-react";
import { cn } from "@/lib/utils";
import RouteMap from "@/components/RouteMap";
import { useTripPlan } from "@/hooks/useTripPlan";
import { Skeleton } from "@/components/ui/skeleton";

const DEMO_TRIP_ID = '11111111-1111-1111-1111-111111111111';

const RouteView = () => {
  const [selectedDay, setSelectedDay] = useState(1);
  const [routeInfo, setRouteInfo] = useState<Array<{ distance: string; duration: string }>>([]);
  const [travelMode, setTravelMode] = useState<"DRIVING" | "BICYCLING" | "WALKING">("DRIVING");
  const { data: tripPlan, isLoading } = useTripPlan(DEMO_TRIP_ID);

  const selectedDayPlaces = tripPlan?.places
    .filter(place => place.day_number === selectedDay)
    .map(place => ({
      lat: place.place.latitude,
      lng: place.place.longitude,
      title: place.place.name
    })) || [];

  const days = tripPlan ? [...new Set(tripPlan.places.map(p => p.day_number))].sort() : [];

  const getTravelModeIcon = (mode: string) => {
    switch (mode) {
      case "DRIVING":
        return <Car className="h-4 w-4" />;
      case "BICYCLING":
        return <Bike className="h-4 w-4" />;
      case "WALKING":
        return <PersonStanding className="h-4 w-4" />;
      default:
        return null;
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
          travelMode={travelMode}
        />

        <Sheet>
          <SheetTrigger asChild>
            <Button 
              className="absolute bottom-4 left-1/2 transform -translate-x-1/2 z-10 bg-white text-black hover:bg-gray-100 shadow-lg"
            >
              <ChevronUp className="h-5 w-5 mr-2" />
              Детали маршрута
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" className="h-[80vh]">
            <div className="space-y-4 h-full overflow-auto pb-20">
              <div className="space-y-2">
                <h2 className="text-lg font-medium text-[#8B8B8B]">День</h2>
                <div className="flex flex-wrap gap-2">
                  {isLoading ? (
                    Array.from({ length: 3 }).map((_, index) => (
                      <Skeleton key={index} className="h-10 w-10" />
                    ))
                  ) : (
                    days.map((day) => (
                      <Button
                        key={day}
                        variant={selectedDay === day ? "default" : "outline"}
                        className={cn(
                          "h-10 w-10",
                          selectedDay === day && "bg-[#FF7F51] text-white hover:bg-[#FF7F51]/90"
                        )}
                        onClick={() => setSelectedDay(day)}
                      >
                        {day}
                      </Button>
                    ))
                  )}
                </div>
              </div>

              <div className="border-t pt-4">
                <h3 className="text-lg font-medium mb-3">Способ передвижения</h3>
                <div className="flex gap-2">
                  {["DRIVING", "BICYCLING", "WALKING"].map((mode) => (
                    <Button
                      key={mode}
                      variant={travelMode === mode ? "default" : "outline"}
                      className={cn(
                        travelMode === mode && "bg-[#FF7F51] text-white hover:bg-[#FF7F51]/90"
                      )}
                      onClick={() => setTravelMode(mode as typeof travelMode)}
                    >
                      {getTravelModeIcon(mode)}
                      <span className="ml-2">
                        {mode === "DRIVING" ? "Авто" : mode === "BICYCLING" ? "Велосипед" : "Пешком"}
                      </span>
                    </Button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {isLoading ? (
                  Array.from({ length: 3 }).map((_, index) => (
                    <Card key={index} className="p-4">
                      <Skeleton className="h-4 w-3/4 mb-2" />
                      <Skeleton className="h-4 w-1/2" />
                    </Card>
                  ))
                ) : (
                  selectedDayPlaces.map((place, index) => (
                    <Card key={index} className="p-4">
                      <h3 className="font-medium">{place.title}</h3>
                      {index < routeInfo.length && (
                        <p className="text-sm text-[#8B8B8B]">
                          {routeInfo[index].distance} • {routeInfo[index].duration}
                        </p>
                      )}
                    </Card>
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
