import { useState, useCallback } from "react";
import { motion } from "framer-motion";
import { useParams, useNavigate } from "react-router-dom";
import { Plus, AlertTriangle, Sparkles, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import TripDay from "@/components/TripDay";
import { useTripPlan, TripPlanPlace } from "@/hooks/useTripPlan";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import Header from "@/components/Header";
import { useLanguage } from "@/i18n";
import { useLocalizedContent } from "@/hooks/useLocalizedContent";
import { DragDropContext, DropResult } from "@hello-pangea/dnd";
import { api } from "@/api";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";

const DEMO_TRIP_ID = '11111111-1111-1111-1111-111111111111';

const Index = () => {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const currentTripId = tripId || DEMO_TRIP_ID;
  const { data: tripPlan, isLoading, error, refetch } = useTripPlan(currentTripId);
  const { t, language } = useLanguage();
  const localizedTripPlan = useLocalizedContent(tripPlan);
  const [addingAttractions, setAddingAttractions] = useState(false);
  const [deleteDayDialogOpen, setDeleteDayDialogOpen] = useState(false);
  const [dayToDelete, setDayToDelete] = useState<number | null>(null);

  const handleRouteClick = () => {
    navigate(`/route/${currentTripId}`, { state: { tripId: currentTripId } });
  };

  // Build events by day
  const eventsByDay = localizedTripPlan?.places.reduce((acc, place) => {
    const ml = place.place.multilingual;
    const lang = (typeof window !== 'undefined' && localStorage.getItem('i18nextLng')) || 'en';
    const translation: any = ml?.[lang] || ml?.['en'] || {};
    
    if (!acc[place.day_number]) {
      acc[place.day_number] = [];
    }
    
    acc[place.day_number].push({
      id: place.id,
      placeId: place.place.id,
      name: translation?.name || place.place.name,
      description: translation?.description || place.place.description || '',
      adress: translation?.address || place.place.address,
      images: place.place.photos || [],
      multilingual: place.place.multilingual
    });
    
    return acc;
  }, {} as Record<number, any[]>) || {};

  const days = Object.keys(eventsByDay).map(Number).sort((a, b) => a - b);

  // Build days payload helper
  const buildDaysPayload = (evtByDay: Record<number, any[]>) => {
    return Object.entries(evtByDay)
      .filter(([_, places]) => places.length > 0)
      .map(([dayNum, places]) => ({
        day: Number(dayNum),
        places: places.map((p: any, idx: number) => ({
          place_id: p.placeId,
          order: idx + 1
        }))
      }));
  };

  // Handle drag end
  const handleDragEnd = useCallback(async (result: DropResult) => {
    const { source, destination } = result;
    if (!destination) return;
    if (source.droppableId === destination.droppableId && source.index === destination.index) return;
    if (!tripPlan) return;

    const sourceDayNum = parseInt(source.droppableId.replace('day-', ''));
    const destDayNum = parseInt(destination.droppableId.replace('day-', ''));

    const newEventsByDay = { ...eventsByDay };
    for (const key of Object.keys(newEventsByDay)) {
      newEventsByDay[Number(key)] = [...newEventsByDay[Number(key)]];
    }

    const [movedItem] = newEventsByDay[sourceDayNum].splice(source.index, 1);
    if (!newEventsByDay[destDayNum]) newEventsByDay[destDayNum] = [];
    newEventsByDay[destDayNum].splice(destination.index, 0, movedItem);

    const daysPayload = buildDaysPayload(newEventsByDay);

    try {
      const response = await api.tripPlans.reorderPlaces(currentTripId, daysPayload);
      if (!response.success) throw new Error(response.error);
      await refetch();
      toast.success(t('Порядок обновлён'));
    } catch (e: any) {
      toast.error(t('Ошибка при перемещении'));
      await refetch();
    }
  }, [tripPlan, eventsByDay, currentTripId, refetch, t]);

  // Delete place
  const handleDeletePlace = useCallback(async (tppId: string, dayNumber: number) => {
    if (!tripPlan) return;

    const newEventsByDay = { ...eventsByDay };
    for (const key of Object.keys(newEventsByDay)) {
      newEventsByDay[Number(key)] = [...newEventsByDay[Number(key)]];
    }

    newEventsByDay[dayNumber] = newEventsByDay[dayNumber].filter((e: any) => e.id !== tppId);
    if (newEventsByDay[dayNumber].length === 0) {
      delete newEventsByDay[dayNumber];
    }

    const daysPayload = buildDaysPayload(newEventsByDay);

    try {
      const response = await api.tripPlans.reorderPlaces(currentTripId, daysPayload);
      if (!response.success) throw new Error(response.error);
      await refetch();
      toast.success(t('placeDeleted'));
    } catch (e: any) {
      toast.error(t('deleteError'));
      await refetch();
    }
  }, [tripPlan, eventsByDay, currentTripId, refetch, t]);

  // Delete day
  const handleDeleteDayRequest = useCallback((dayNumber: number) => {
    const hasPlaces = eventsByDay[dayNumber]?.length > 0;
    if (hasPlaces) {
      setDayToDelete(dayNumber);
      setDeleteDayDialogOpen(true);
    } else {
      performDeleteDay(dayNumber);
    }
  }, [eventsByDay]);

  const performDeleteDay = useCallback(async (dayNumber: number) => {
    if (!tripPlan) return;
    setDeleteDayDialogOpen(false);
    setDayToDelete(null);

    const newEventsByDay = { ...eventsByDay };
    delete newEventsByDay[dayNumber];

    // Also remove extra days
    setExtraDays(prev => prev.filter(d => d !== dayNumber));

    const daysPayload = buildDaysPayload(newEventsByDay);

    try {
      const response = await api.tripPlans.reorderPlaces(currentTripId, daysPayload);
      if (!response.success) throw new Error(response.error);
      await refetch();
      toast.success(t('dayDeleted'));
    } catch (e: any) {
      toast.error(t('deleteError'));
      await refetch();
    }
  }, [tripPlan, eventsByDay, currentTripId, refetch, t]);

  // Add day
  const handleAddDay = useCallback(async () => {
    if (!tripPlan) return;
    const maxDay = days.length > 0 ? Math.max(...days) : 0;
    const nextDay = maxDay + 1;
    toast.success(t("День {day} добавлен").replace("{day}", nextDay.toString()));
    setExtraDays(prev => [...prev, nextDay]);
  }, [tripPlan, days, t]);

  // Add attractions via AI
  const handleAddAttractions = useCallback(async () => {
    if (!tripPlan) return;
    setAddingAttractions(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      const userId = user?.id || null;

      // Get destination from plan name
      const destination = tripPlan.name || 'interesting place';
      const maxDay = days.length > 0 ? Math.max(...days) : 0;

      // Collect existing place names to avoid duplicates
      const existingPlaceNames = tripPlan.places.map(p => p.place.name).filter(Boolean);

      const { data, error } = await supabase.functions.invoke("ai-trip-planner", {
        body: {
          filters: {
            destinations: destination,
            activities: ['sightseeing', 'culture', 'food'],
            duration: ['weekend'], // 2 days
            budget: ['medium']
          },
          aiModel: 'openai',
          language,
          userId,
          existingTripPlanId: currentTripId,
          startDay: maxDay + 1,
          existingPlaceNames
        }
      });

      if (error) throw new Error(error.message);
      if (!data?.success) throw new Error(data?.error || 'Failed');

      // The AI planner creates a new plan. We need to merge the new places into existing plan.
      // Get the new plan's places and add them to the current plan
      if (data.tripPlanId) {
        // Fetch new plan's days
        const newPlanResponse = await api.tripPlans.getFullTripPlan(data.tripPlanId, language);
        if (newPlanResponse.success && newPlanResponse.data) {
          const newPlaces = newPlanResponse.data.places;
          
          // Build merged days payload
          const currentDaysPayload = buildDaysPayload(eventsByDay);
          
          // Add new places with adjusted day numbers (only first 2 days)
          const newDaysByNum: Record<number, any[]> = {};
          for (const p of newPlaces) {
            if (!newDaysByNum[p.day_number]) newDaysByNum[p.day_number] = [];
            newDaysByNum[p.day_number].push(p);
          }
          
          const newDayNums = Object.keys(newDaysByNum).map(Number).sort((a, b) => a - b).slice(0, 2);
          const additionalDays = newDayNums.map((origDay, idx) => ({
            day: maxDay + 1 + idx,
            places: newDaysByNum[origDay].map((p: any, pidx: number) => ({
              place_id: p.place.id,
              order: pidx + 1
            }))
          }));

          const mergedDays = [...currentDaysPayload, ...additionalDays];
          
          // Update current plan with merged days
          await api.tripPlans.reorderPlaces(currentTripId, mergedDays);
          
          // Delete the temporary new plan
          await api.tripPlans.delete(data.tripPlanId);
        }
      }

      await refetch();
      toast.success(t('attractionsAdded'));
    } catch (e: any) {
      console.error('Add attractions error:', e);
      toast.error(t('attractionsError'));
    } finally {
      setAddingAttractions(false);
    }
  }, [tripPlan, days, eventsByDay, currentTripId, language, refetch, t]);

  const [extraDays, setExtraDays] = useState<number[]>([]);
  const allDays = [...new Set([...days, ...extraDays])].sort((a, b) => a - b);
  const displayDays = allDays.filter(d => eventsByDay[d]?.length > 0 || extraDays.includes(d));

  return (
    <div className="min-h-screen bg-[#D3E4FD1A]">
      <Header 
        title={isLoading ? undefined : localizedTripPlan?.name || tripPlan?.name}
        tripId={currentTripId}
        onRouteClick={handleRouteClick}
      />

      <main className="container mx-auto px-4 py-6 space-y-6">
        {/* Expiry warning for temporary plans */}
        {tripPlan?.access === "TEMPORARY" && tripPlan?.expires_at && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="font-medium text-amber-800">
                {language === "ru" ? "Временный план" : language === "es" ? "Plan temporal" : "Temporary Plan"}
              </p>
              <p className="text-sm text-amber-700 mt-0.5">
                {(() => {
                  const diff = new Date(tripPlan.expires_at!).getTime() - Date.now();
                  const hours = Math.max(0, Math.floor(diff / (1000 * 60 * 60)));
                  const mins = Math.max(0, Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)));
                  if (language === "ru") return `Этот план будет удалён через ${hours}ч ${mins}мин. Авторизуйтесь, чтобы сохранить.`;
                  if (language === "es") return `Este plan se eliminará en ${hours}h ${mins}min. Inicie sesión para guardarlo.`;
                  return `This plan will be deleted in ${hours}h ${mins}m. Sign in to save it.`;
                })()}
              </p>
              <Button 
                size="sm" 
                variant="outline" 
                className="mt-2 border-amber-400 text-amber-800 hover:bg-amber-100"
                onClick={() => navigate("/auth")}
              >
                {language === "ru" ? "Войти" : language === "es" ? "Iniciar sesión" : "Sign In"}
              </Button>
            </div>
          </div>
        )}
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
            {t('Произошла ошибка при загрузке данных')}
          </Card>
        ) : (
          <DragDropContext onDragEnd={handleDragEnd}>
            {displayDays.map((day) => (
              <TripDay 
                key={`day-${day}`} 
                day={{
                  dayNumber: day,
                  events: eventsByDay[day] || []
                }}
                onDeletePlace={handleDeletePlace}
                onDeleteDay={handleDeleteDayRequest}
              />
            ))}
          </DragDropContext>
        )}
        
        {!isLoading && !error && (
          <div className="space-y-3">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="w-full"
              onClick={handleAddDay}
            >
              <Card className="p-4 flex items-center justify-center gap-2 text-[#8B8B8B] hover:text-[#FF7F51] transition-colors bg-white shadow-sm">
                <Plus className="h-5 w-5" />
                <span className="font-medium">{t('addDay')}</span>
              </Card>
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="w-full"
              onClick={handleAddAttractions}
              disabled={addingAttractions}
            >
              <Card className="p-4 flex items-center justify-center gap-2 text-[#8B8B8B] hover:text-primary transition-colors bg-white shadow-sm">
                {addingAttractions ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Sparkles className="h-5 w-5" />
                )}
                <span className="font-medium">
                  {addingAttractions ? t('addingAttractions') : t('addAttractions')}
                </span>
              </Card>
            </motion.button>
          </div>
        )}
      </main>

      {/* Delete day confirmation dialog */}
      <Dialog open={deleteDayDialogOpen} onOpenChange={setDeleteDayDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('deleteDayConfirmTitle')}</DialogTitle>
            <DialogDescription>{t('deleteDayConfirmMessage')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDayDialogOpen(false)}>
              {t('cancel')}
            </Button>
            <Button variant="destructive" onClick={() => dayToDelete && performDeleteDay(dayToDelete)}>
              {t('delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Index;
