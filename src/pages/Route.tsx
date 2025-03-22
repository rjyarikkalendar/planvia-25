
import { useState } from "react";
import { useParams } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ChevronUp, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import RouteMap from "@/components/RouteMap";
import { useTripPlan } from "@/hooks/useTripPlan";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import Header from "@/components/Header";
import { useLanguage } from "@/i18n";

const DEMO_TRIP_ID = '11111111-1111-1111-1111-111111111111';
const SHEET_HEIGHTS = ['25vh', 'calc(100vh - 180px)']; // More space for header

const RouteView = () => {
  const { tripId } = useParams();
  const currentTripId = tripId || DEMO_TRIP_ID;
  const [selectedDay, setSelectedDay] = useState(1);
  const [routeInfo, setRouteInfo] = useState<Array<{ distance: string; duration: string }>>([]);
  const [sheetHeightIndex, setSheetHeightIndex] = useState(0);
  const [isSheetOpen, setIsSheetOpen] = useState(true);
  const { data: tripPlan, isLoading } = useTripPlan(currentTripId);
  const isMobile = useIsMobile();
  const { t } = useLanguage();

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

  const toggleSheet = () => {
    setIsSheetOpen(!isSheetOpen);
  };

  return (
    <div className="h-screen flex flex-col">
      <div className="sticky top-0 z-[2000]">
        <Header 
          title={isLoading ? undefined : tripPlan?.name}
          showTabs={true}
        />
      </div>

      <div className="flex-1 relative">
        <RouteMap
          locations={selectedDayPlaces}
          selectedDay={selectedDay}
          allLocations={allPlacesByDay}
          onRouteUpdate={setRouteInfo}
        />

        {/* Route Details Button - Positioned below header */}
        <div 
          className="fixed left-1/2 transform -translate-x-1/2 bottom-0 z-[60] mb-2 pointer-events-auto"
        >
          <button 
            className="bg-white text-black hover:bg-gray-100 shadow-lg rounded-lg px-6 py-2 flex items-center"
            onClick={toggleSheet}
          >
            {isSheetOpen ? (
              <>
                <ChevronDown className="h-5 w-5 mr-2" />
                {t('hideDetails')}
              </>
            ) : (
              <>
                <ChevronUp className="h-5 w-5 mr-2" />
                {t('showDetails')}
              </>
            )}
          </button>
        </div>

        {isSheetOpen && (
          <Sheet open forceMount>
            <SheetContent 
              side="bottom" 
              className="p-0 overflow-hidden transition-[height] duration-300 z-[50]"
              style={{ height: SHEET_HEIGHTS[sheetHeightIndex] }}
            >
              <SheetTitle className="sr-only">{t('routeDetails')}</SheetTitle>
              
              {/* Sheet toggle button */}
              <div className="flex justify-center border-b pb-2">
                <button 
                  className="text-black hover:bg-gray-100 rounded-lg px-4 py-1 flex items-center"
                  onClick={handleSheetClick}
                >
                  {sheetHeightIndex === 0 ? (
                    <>
                      <ChevronUp className="h-5 w-5 mr-2" />
                      {t('expandDetails')}
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-5 w-5 mr-2" />
                      {t('collapseDetails')}
                    </>
                  )}
                </button>
              </div>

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
                        {String(day).padStart(2, '0')} {t('day')}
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
        )}
      </div>
    </div>
  );
};

export default RouteView;
