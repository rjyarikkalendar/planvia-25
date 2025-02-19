import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { ChevronLeft, ChevronUp, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";
import RouteMap from "@/components/RouteMap";
import { useTripPlan } from "@/hooks/useTripPlan";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";

const DEMO_TRIP_ID = '11111111-1111-1111-1111-111111111111';
const SHEET_HEIGHTS = ['25vh', 'calc(100vh - 129px)']; // 114px header + 15px offset

const RouteView = () => {
  const [selectedDay, setSelectedDay] = useState(1);
  const [routeInfo, setRouteInfo] = useState<Array<{ distance: string; duration: string }>>([]);
  const [sheetHeightIndex, setSheetHeightIndex] = useState(0);
  const { data: tripPlan, isLoading } = useTripPlan(DEMO_TRIP_ID);
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  const allPlacesByDay = tripPlan?.places.reduce((acc, place) => {
    if (!acc[place.day_number]) {
      acc[place.day_number] = [];
    }
    acc[place.day_number].push({
      lat: place.place.latitude,
      lng: place.place.longitude,
      title: place.place.name,
      address: place.place.address
    });
    return acc;
  }, {} as Record<number, Array<{ lat: number; lng: number; title: string; address: string }>>) || {};

  const selectedDayPlaces = allPlacesByDay[selectedDay] || [];
  const days = tripPlan ? [...new Set(tripPlan.places.map(p => p.day_number))].sort() : [];

  const handleSheetClick = () => {
    setSheetHeightIndex((prev) => (prev === 0 ? 1 : 0));
  };

  return (
    <div className="h-screen flex flex-col">
      <header className="sticky top-0 z-[1000] bg-white shadow-sm pointer-events-auto">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => navigate(-1)}
              className="p-2.5 rounded-md text-black hover:bg-gray-100 pointer-events-auto"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <h1 className="text-xl font-medium text-black">
              {isLoading ? <Skeleton className="h-6 w-32" /> : tripPlan?.name}
            </h1>
          </div>
          <button className="p-2.5 rounded-md text-black hover:bg-gray-100 pointer-events-auto">
            <Settings2 className="h-5 w-5" />
          </button>
        </div>
        <div className="container mx-auto px-4 pb-3">
          <div className="nav-tabs-list">
            <button
              onClick={() => navigate('/')}
              className="nav-tab plan"
            >
              План
            </button>
            <button
              className="nav-tab route active"
            >
              Маршрут
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 relative">
        <RouteMap
          locations={selectedDayPlaces}
          selectedDay={selectedDay}
          allLocations={allPlacesByDay}
          onRouteUpdate={setRouteInfo}
        />

        <div className="fixed left-1/2 transform -translate-x-1/2 z-[999] pointer-events-auto transition-[bottom] duration-300"
             style={{ bottom: sheetHeightIndex === 0 ? `${SHEET_HEIGHTS[0]}` : `${SHEET_HEIGHTS[1]}` }}>
          <button 
            className="bg-white text-black hover:bg-gray-100 shadow-lg rounded-t-lg px-4 py-2 flex items-center"
            onClick={handleSheetClick}
          >
            <ChevronUp className="h-5 w-5 mr-2" />
            {isMobile ? "Детали" : "Детали маршрута"}
          </button>
        </div>

        <Sheet open>
          <SheetContent 
            side="bottom" 
            className="p-0 overflow-hidden transition-[height] duration-300"
            style={{ height: SHEET_HEIGHTS[sheetHeightIndex] }}
          >
            <div className="p-6 space-y-4 h-full overflow-auto">
              <div className="flex gap-2 px-4 overflow-x-auto no-scrollbar">
                {isLoading ? (
                  Array.from({ length: 3 }).map((_, index) => (
                    <Skeleton key={index} className="h-12 w-[120px] flex-shrink-0" />
                  ))
                ) : (
                  days.map((day) => (
                    <button
                      key={day}
                      onClick={() => setSelectedDay(day)}
                      className={cn(
                        "h-12 w-[120px] flex-shrink-0 text-base rounded-md",
                        selectedDay === day 
                          ? "bg-[#FF7F51] text-white hover:bg-[#FF7F51]/90" 
                          : "border border-gray-200 hover:bg-gray-50"
                      )}
                    >
                      {String(day).padStart(2, '0')} день
                    </button>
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
                      <Card className="p-4 space-y-1">
                        <h3 className="font-medium">{place.title}</h3>
                        <p className="text-sm text-[#8B8B8B]">{place.address}</p>
                      </Card>
                      {index < routeInfo.length && (
                        <div className="py-3 px-4 flex items-center">
                          <div className="w-1 h-14 bg-[#FF7F51]/10 rounded-full relative mr-3">
                            <div className="absolute top-0 left-0 w-full bg-[#FF7F51] rounded-full h-full" 
                                 style={{ 
                                   transform: 'scaleY(0.7)', 
                                   transformOrigin: 'top' 
                                 }} 
                            />
                          </div>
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
