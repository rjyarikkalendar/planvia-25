import { useState } from "react";
import { useParams, useLocation } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { ChevronUp, ChevronDown } from "lucide-react";
import RouteMap from "@/components/RouteMap";
import { useTripPlan } from "@/hooks/useTripPlan";
import { Skeleton } from "@/components/ui/skeleton";
import { useIsMobile } from "@/hooks/use-mobile";
import Header from "@/components/Header";
import { useLanguage } from "@/i18n";
import { Button } from "@/components/ui/button";

const DEMO_TRIP_ID = '11111111-1111-1111-1111-111111111111';
const SHEET_HEIGHTS = ['25vh', 'calc(100vh - 180px)']; // More space for header

const RouteView = () => {
  const { tripId } = useParams();
  const location = useLocation();
  
  // Если ID не передан в URL, проверяем state из location (для переходов через Link)
  const stateId = location.state?.tripId;
  
  // Приоритет: URL params > state > demo ID
  const currentTripId = tripId || stateId || DEMO_TRIP_ID;
  
  const [selectedDay, setSelectedDay] = useState(1);
  const [routeInfo, setRouteInfo] = useState<Array<{ distance: string; duration: string }>>([]);
  const [sheetHeightIndex, setSheetHeightIndex] = useState(0);
  const [showSheet, setShowSheet] = useState(true);
  const { data: tripPlan, isLoading } = useTripPlan(currentTripId);
  const isMobile = useIsMobile();
  const { t, localizeContent } = useLanguage();

  // Локализуем данные плана поездки
  const localizedTripPlan = localizeContent(tripPlan);

  const allPlacesByDay = localizedTripPlan?.places.reduce((acc, place) => {
    // Локализуем каждое место
    const localizedPlace = localizeContent(place.place);
    
    if (!acc[place.day_number]) {
      acc[place.day_number] = [];
    }
    
    acc[place.day_number].push({
      lat: place.place.latitude,
      lng: place.place.longitude,
      title: localizedPlace?.name || place.place.name,
      address: localizedPlace?.address || place.place.address,
      multilingual: place.place.multilingual
    });
    
    return acc;
  }, {} as Record<number, Array<{ lat: number; lng: number; title: string; address: string; multilingual?: any }>>) || {};

  const selectedDayPlaces = allPlacesByDay[selectedDay] || [];
  const days = tripPlan ? [...new Set(tripPlan.places.map(p => p.day_number))].sort((a, b) => a - b) : [];

  const toggleSheetHeight = () => {
    setSheetHeightIndex((prev) => (prev === 0 ? 1 : 0));
  };

  const toggleSheet = () => {
    setShowSheet(!showSheet);
  };

  // Добавим логирование для отладки передачи ID
  console.log("Route page - Current Trip ID:", currentTripId);
  console.log("Route page - URL tripId:", tripId);
  console.log("Route page - State tripId:", stateId);

  return (
    <div className="h-screen flex flex-col">
      <div className="sticky top-0 z-[2000]">
        <Header 
          title={isLoading ? undefined : localizedTripPlan?.name || tripPlan?.name}
          showTabs={true}
          tripId={currentTripId}
        />
      </div>

      <div className="flex-1 relative" style={{ touchAction: 'none' }}>
        <RouteMap
          locations={selectedDayPlaces}
          selectedDay={selectedDay}
          allLocations={allPlacesByDay}
          onRouteUpdate={setRouteInfo}
        />

        <div 
          className="fixed left-1/2 transform -translate-x-1/2 z-[60]"
          style={{ bottom: showSheet ? `calc(${SHEET_HEIGHTS[sheetHeightIndex]} + 12px)` : '16px' }}
        >
          <Button 
            className="bg-white text-black hover:bg-gray-100 shadow-lg rounded-lg px-6 py-2 flex items-center gap-2"
            onClick={toggleSheet}
          >
            {showSheet ? (
              <>
                <ChevronDown className="h-5 w-5" />
                {t('hideDetails')}
              </>
            ) : (
              <>
                <ChevronUp className="h-5 w-5" />
                {t('routeDetails')}
              </>
            )}
          </Button>
        </div>

        {showSheet && (
          <div 
            className="fixed bottom-0 left-0 right-0 z-[50] bg-white shadow-lg rounded-t-lg transition-all duration-300"
            style={{ 
              height: SHEET_HEIGHTS[sheetHeightIndex],
              transform: showSheet ? 'translateY(0)' : 'translateY(100%)'
            }}
          >
            <div className="flex justify-center border-b p-3">
              <Button 
                variant="ghost"
                className="flex items-center gap-2"
                onClick={toggleSheetHeight}
              >
                <span className="font-medium">{t('routeDetails')}</span>
                {sheetHeightIndex === 0 ? (
                  <ChevronUp className="h-5 w-5" />
                ) : (
                  <ChevronDown className="h-5 w-5" />
                )}
              </Button>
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
                      className={`h-12 w-[120px] flex-shrink-0 text-base rounded-md ${
                        selectedDay === day 
                          ? "bg-[#FF7F51] text-white hover:bg-[#FF7F51]/90" 
                          : "border border-gray-200 hover:bg-gray-50"
                      }`}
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
          </div>
        )}
      </div>
    </div>
  );
};

export default RouteView;
