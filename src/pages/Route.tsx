import { useEffect, useMemo, useState } from "react";
import { useParams, useLocation, useNavigate } from "react-router-dom";
import { ChevronUp, ChevronDown, LogIn, AlertTriangle } from "lucide-react";
import RouteMap from "@/components/RouteMap";
import RouteDetailsPanel from "@/components/RouteDetailsPanel";
import { useTripPlan } from "@/hooks/useTripPlan";
import { useIsMobile } from "@/hooks/use-mobile";
import Header from "@/components/Header";
import { useLanguage } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";

const DEMO_TRIP_ID = '11111111-1111-1111-1111-111111111111';
const SHEET_HEIGHTS = ['25vh', 'calc(100vh - 180px)'];

const RouteView = () => {
  const { tripId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const stateId = location.state?.tripId;
  const currentTripId = tripId || stateId || DEMO_TRIP_ID;

  const [selectedDay, setSelectedDay] = useState(1);
  const [routeInfo, setRouteInfo] = useState<Array<{ distance: string; duration: string }>>([]);
  const [sheetHeightIndex, setSheetHeightIndex] = useState(0);
  const [showSheet, setShowSheet] = useState(true);
  const [showAuthPrompt, setShowAuthPrompt] = useState(false);
  const { data: tripPlan, isLoading } = useTripPlan(currentTripId);
  const isMobile = useIsMobile();
  const { t, language, localizeContent } = useLanguage();
  const isRu = language === "ru";

  // Check if plan is TEMPORARY and user is not logged in
  useEffect(() => {
    if (!tripPlan) return;
    if (tripPlan.access === "TEMPORARY") {
      supabase.auth.getUser().then(({ data: { user } }) => {
        if (!user) {
          setShowAuthPrompt(true);
        }
      });
    }
  }, [tripPlan]);

  const localizedTripPlan = useMemo(() => localizeContent(tripPlan), [tripPlan, localizeContent]);

  const allPlacesByDay = useMemo(() => {
    return localizedTripPlan?.places.reduce((acc, place) => {
      if (place.place.latitude == null || place.place.longitude == null) return acc;
      const localizedPlace = localizeContent(place.place);
      if (!acc[place.day_number]) acc[place.day_number] = [];
      acc[place.day_number].push({
        lat: place.place.latitude,
        lng: place.place.longitude,
        title: localizedPlace?.name || place.place.name,
        address: localizedPlace?.address || place.place.address,
        multilingual: place.place.multilingual
      });
      return acc;
    }, {} as Record<number, Array<{ lat: number; lng: number; title: string; address: string; multilingual?: any }>>) || {};
  }, [localizedTripPlan, localizeContent]);

  const selectedDayPlaces = useMemo(() => allPlacesByDay[selectedDay] || [], [allPlacesByDay, selectedDay]);
  const days = useMemo(
    () => (tripPlan ? [...new Set(tripPlan.places.map(p => p.day_number))].sort((a, b) => a - b) : []),
    [tripPlan]
  );

  useEffect(() => {
    if (days.length > 0 && !days.includes(selectedDay)) {
      setSelectedDay(days[0]);
    }
  }, [days, selectedDay]);

  const authPromptDialog = (
    <Dialog open={showAuthPrompt} onOpenChange={setShowAuthPrompt}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-500" />
            {isRu ? "Сохраните свой план" : "Save Your Plan"}
          </DialogTitle>
          <DialogDescription>
            {isRu
              ? "Этот план будет автоматически удалён через 7 дней. Войдите в аккаунт, чтобы сохранить его навсегда."
              : "This plan will be automatically deleted in 7 days. Sign in to save it permanently."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={() => setShowAuthPrompt(false)}>
            {isRu ? "Позже" : "Later"}
          </Button>
          <Button onClick={() => navigate("/auth")}>
            <LogIn className="h-4 w-4 mr-2" />
            {isRu ? "Войти" : "Sign In"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  // Desktop layout: side panel + map
  if (!isMobile) {
    return (
      <div className="h-screen flex flex-col">
        {authPromptDialog}
        <div className="sticky top-0 z-[2000]">
          <Header
            title={isLoading ? undefined : localizedTripPlan?.name || tripPlan?.name}
            showTabs={true}
            tripId={currentTripId}
          />
          {tripPlan?.generation_status === "streaming" && (
            <div className="bg-primary/10 text-primary text-xs text-center py-1.5 border-b border-primary/20">
              {isRu
                ? `AI генерирует план... ${tripPlan.days_generated || 0}/${tripPlan.total_days_planned || "?"} дней готово`
                : `AI is generating your plan... ${tripPlan.days_generated || 0}/${tripPlan.total_days_planned || "?"} days ready`}
            </div>
          )}
        </div>
        <div className="flex-1 flex overflow-hidden">
          {/* Side panel */}
          <div className="w-[380px] flex-shrink-0 border-r border-border bg-background overflow-hidden">
            <RouteDetailsPanel
              days={days}
              selectedDay={selectedDay}
              onSelectDay={setSelectedDay}
              places={selectedDayPlaces}
              routeInfo={routeInfo}
              isLoading={isLoading}
            />
          </div>
          {/* Map */}
          <div className="flex-1 relative">
            <RouteMap
              locations={selectedDayPlaces}
              selectedDay={selectedDay}
              allLocations={allPlacesByDay}
              onRouteUpdate={setRouteInfo}
            />
          </div>
        </div>
      </div>
    );
  }

  // Mobile layout: bottom sheet over map
  return (
    <div className="h-screen flex flex-col">
      {authPromptDialog}
      <div className="sticky top-0 z-[2000]">
        <Header
          title={isLoading ? undefined : localizedTripPlan?.name || tripPlan?.name}
          showTabs={true}
          tripId={currentTripId}
        />
      </div>

      <div className="flex-1 relative">
        {/* Map takes full area */}
        <div className="absolute inset-0">
          <RouteMap
            locations={selectedDayPlaces}
            selectedDay={selectedDay}
            allLocations={allPlacesByDay}
            onRouteUpdate={setRouteInfo}
          />
        </div>

        {/* Toggle button - positioned above sheet */}
        <div
          className="absolute left-1/2 transform -translate-x-1/2 z-[60]"
          style={{ bottom: showSheet ? `calc(${SHEET_HEIGHTS[sheetHeightIndex]} + 12px)` : '16px' }}
        >
          <Button
            className="bg-background text-foreground hover:bg-muted shadow-lg rounded-lg px-6 py-2 flex items-center gap-2"
            onClick={() => setShowSheet(!showSheet)}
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

        {/* Bottom sheet */}
        {showSheet && (
          <div
            className="absolute bottom-0 left-0 right-0 z-[50] bg-background shadow-lg rounded-t-xl transition-all duration-300"
            style={{ height: SHEET_HEIGHTS[sheetHeightIndex] }}
          >
            <div className="flex justify-center border-b p-2">
              <Button
                variant="ghost"
                size="sm"
                className="flex items-center gap-2"
                onClick={() => setSheetHeightIndex(prev => (prev === 0 ? 1 : 0))}
              >
                <span className="font-medium text-sm">{t('routeDetails')}</span>
                {sheetHeightIndex === 0 ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </Button>
            </div>
            <div className="h-[calc(100%-48px)] overflow-hidden">
              <RouteDetailsPanel
                days={days}
                selectedDay={selectedDay}
                onSelectDay={setSelectedDay}
                places={selectedDayPlaces}
                routeInfo={routeInfo}
                isLoading={isLoading}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default RouteView;
