import { useState, useCallback, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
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
import AddPlacesDialog, { PlaceCategory } from "@/components/AddPlacesDialog";
import { useGenerationProgress } from "@/contexts/GenerationProgressContext";
import { GenerationOverlay } from "@/components/GenerationOverlay";
import { GenerationStickyBar } from "@/components/GenerationStickyBar";
import { useQueryClient } from "@tanstack/react-query";
import { usePlanViewTracker } from "@/hooks/usePlanViewTracker";
import TravelpayoutsWidget from "@/components/booking/TravelpayoutsWidget";
import { flightWidgetUrl } from "@/config/tripServices";
import { useFlightDestination } from "@/hooks/useFlightDestination";
import { Plane } from "lucide-react";
import PageHead from "@/components/PageHead";
import PlanConcierge from "@/components/PlanConcierge";
import PlanPlusTools from "@/components/PlanPlusTools";

const DEMO_TRIP_ID = '11111111-1111-1111-1111-111111111111';

const Index = () => {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const currentTripId = tripId || DEMO_TRIP_ID;
  const { data: tripPlan, isLoading, error, refetch } = useTripPlan(currentTripId);
  usePlanViewTracker(tripId || null);
  const { t, language } = useLanguage();
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [sessionFp, setSessionFp] = useState<string>("");

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setCurrentUserId(user?.id ?? null);
      if (user) {
        const { data: roles } = await (supabase as any)
          .from("user_roles").select("role").eq("user_id", user.id);
        setIsAdminUser((roles || []).some((r: any) => r.role === "admin"));
      }
      try {
        const { getBrowserFingerprint } = await import("@/lib/fingerprint");
        setSessionFp(await getBrowserFingerprint());
      } catch { /* ignore */ }
    })();
  }, []);

  const isOwner = !!tripPlan?.user_id && tripPlan.user_id === currentUserId;
  // TEMPORARY drafts are editable only by the session that created them
  // (legacy drafts without a stored fingerprint remain editable for back-compat).
  const isTempSessionOwner = tripPlan?.access === "TEMPORARY" && (
    !tripPlan?.session_fingerprint || (!!sessionFp && sessionFp === tripPlan.session_fingerprint)
  );
  const canEdit = isOwner || isAdminUser || isTempSessionOwner;


  const handleClonePlan = async () => {
    if (!currentUserId) { navigate("/auth"); return; }
    if (!tripId) return;
    setCloning(true);
    try {
      const { data, error } = await supabase.functions.invoke(`plans-clone/${tripId}`, { method: "POST" });
      if (error) throw error;
      if (data?.success && data?.tripPlanId) {
        toast.success(language === "ru" ? "План добавлен к вашим" : language === "es" ? "Plan añadido a los tuyos" : "Plan added to yours");
        navigate(`/plan/${data.tripPlanId}`);
      } else {
        throw new Error(data?.error || "clone_failed");
      }
    } catch (e: any) {
      toast.error(e?.message || "Error");
    } finally {
      setCloning(false);
    }
  };


  // Always start at the top (first day) when navigating to a plan.
  // Disable browser scroll restoration that may jump to mid-page.
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      const prev = window.history.scrollRestoration;
      window.history.scrollRestoration = 'manual';
      window.scrollTo(0, 0);
      return () => { window.history.scrollRestoration = prev; };
    }
    window.scrollTo(0, 0);
  }, [currentTripId]);

  const localizedTripPlan = useLocalizedContent(tripPlan);
  const flightDestination = useFlightDestination(tripPlan);
  const [addingAttractions, setAddingAttractions] = useState(false);
  const [deleteDayDialogOpen, setDeleteDayDialogOpen] = useState(false);
  const [dayToDelete, setDayToDelete] = useState<number | null>(null);
  const [addPlacesDialogOpen, setAddPlacesDialogOpen] = useState(false);
  const [addPlacesDay, setAddPlacesDay] = useState<number | null>(null);
  const [addingPlaces, setAddingPlaces] = useState(false);

  // Progress tracking — overlay/sticky bar driven by global context.
  const {
    planId: trackedPlanId,
    status: genStatus,
    firstBatchReady,
    startTracking,
    markFirstBatchReady,
    stopTracking,
    reportObservedProgress,
  } = useGenerationProgress();
  const queryClient = useQueryClient();

  // If user lands directly on /plan/:id while plan is still generating but
  // tracker is idle (e.g. page refresh), auto-start tracking.
  useEffect(() => {
    if (!tripPlan) return;
    const isStillGenerating =
      tripPlan.generation_status === "pending" || tripPlan.generation_status === "streaming";
    if (isStillGenerating && trackedPlanId !== currentTripId) {
      startTracking(currentTripId, tripPlan.total_days_planned ?? 0);
    }
  }, [tripPlan, currentTripId, trackedPlanId, startTracking]);

  // First batch is "ready" once we have at least one day with at least one
  // place that has a photo (so layout is meaningful, not skeleton).
  useEffect(() => {
    if (!tripPlan || trackedPlanId !== currentTripId) return;
    if (firstBatchReady) return;
    const hasRenderablePlace = (tripPlan.places || []).some(
      (p) => (p.place.photos && p.place.photos.length > 0) || !!p.place.name,
    );
    if (hasRenderablePlace && (tripPlan.places?.length ?? 0) > 0) {
      markFirstBatchReady();
    }
  }, [tripPlan, trackedPlanId, currentTripId, firstBatchReady, markFirstBatchReady]);

  // Sync observed progress to context: count distinct day_numbers that have
  // at least one place loaded. Prevents the "0/14" lag when DB days_generated
  // hasn't caught up (e.g. on cache hit or page refresh mid-stream).
  useEffect(() => {
    if (!tripPlan || trackedPlanId !== currentTripId) return;
    const distinctDays = new Set((tripPlan.places || []).map((p) => p.day_number)).size;
    const total = tripPlan.total_days_planned ?? 0;
    if (distinctDays > 0 || total > 0) {
      reportObservedProgress(distinctDays, total);
    }
  }, [tripPlan, trackedPlanId, currentTripId, reportObservedProgress]);

  // When status becomes done/failed, fade out and clear after a beat.
  useEffect(() => {
    if (trackedPlanId !== currentTripId) return;
    if (genStatus === "done" || genStatus === "failed") {
      const timer = window.setTimeout(() => stopTracking(), 1500);
      return () => window.clearTimeout(timer);
    }
  }, [genStatus, trackedPlanId, currentTripId, stopTracking]);

  // Realtime: invalidate the plan query whenever new places are inserted /
  // updated for this plan (catches new batches arriving from the AI worker
  // and any photo/translation backfill).
  useEffect(() => {
    if (!currentTripId) return;

    let debounceTimer: number | null = null;
    const scheduleInvalidate = () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ["tripPlan", currentTripId] });
      }, 250);
    };

    const channel = supabase
      .channel(`plan-realtime-${currentTripId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "trip_plan_places", filter: `trip_plan_id=eq.${currentTripId}` },
        scheduleInvalidate,
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "trip_plans", filter: `id=eq.${currentTripId}` },
        scheduleInvalidate,
      )
      .subscribe();
    return () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      try { supabase.removeChannel(channel); } catch { /* noop */ }
    };
  }, [currentTripId, queryClient]);

  // Realtime: subscribe to UPDATEs on the `places` table for places currently
  // in the plan — catches photo backfill and translation updates that don't
  // touch `trip_plan_places`.
  useEffect(() => {
    if (!currentTripId || !tripPlan?.places?.length) return;
    const placeIds = Array.from(new Set(tripPlan.places.map((p) => p.place.id))).filter(Boolean);
    if (placeIds.length === 0) return;

    let debounceTimer: number | null = null;
    const scheduleInvalidate = () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ["tripPlan", currentTripId] });
      }, 400);
    };

    // Postgres changes filter supports `in.(...)` syntax
    const filter = `id=in.(${placeIds.join(",")})`;
    const channel = supabase
      .channel(`places-realtime-${currentTripId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "places", filter },
        scheduleInvalidate,
      )
      .subscribe();

    return () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      try { supabase.removeChannel(channel); } catch { /* noop */ }
    };
  }, [currentTripId, tripPlan?.places, queryClient]);

  const isTrackingThis = trackedPlanId === currentTripId;
  const showOverlay = isTrackingThis && !firstBatchReady && (genStatus === "pending" || genStatus === "streaming");
  const showStickyBar = isTrackingThis && firstBatchReady && (genStatus === "pending" || genStatus === "streaming");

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

  // Normalize days: ensure sequential numbering starting from 1, dropping empty days
  const normalizeDays = (dayMap: Record<number, any[]>): Record<number, any[]> => {
    const sortedDays = Object.keys(dayMap).map(Number).sort((a, b) => a - b);
    const normalized: Record<number, any[]> = {};
    let expectedDay = 1;
    for (const day of sortedDays) {
      if (dayMap[day] && dayMap[day].length > 0) {
        normalized[expectedDay] = dayMap[day];
        expectedDay++;
      }
    }
    return normalized;
  };

  // Build days payload helper — always normalizes before sending
  const buildDaysPayload = (evtByDay: Record<number, any[]>) => {
    const normalized = normalizeDays(evtByDay);
    return Object.entries(normalized)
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
    if (!canEdit) return;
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

    // Build new map: drop the deleted day and shift later days down by 1
    const newEventsByDay: Record<number, any[]> = {};
    Object.keys(eventsByDay)
      .map(Number)
      .sort((a, b) => a - b)
      .forEach((d) => {
        if (d === dayNumber) return; // places of this day are removed
        const newKey = d > dayNumber ? d - 1 : d;
        newEventsByDay[newKey] = [...eventsByDay[d]];
      });

    // Shift extra (empty) days too, and drop the deleted one
    setExtraDays((prev) =>
      prev
        .filter((d) => d !== dayNumber)
        .map((d) => (d > dayNumber ? d - 1 : d))
    );

    // buildDaysPayload normalizes automatically (sequential from 1, drops empty days)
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
      const destination = tripPlan.name || 'interesting place';
      const maxDay = days.length > 0 ? Math.max(...days) : 0;
      const existingPlaceNames = tripPlan.places.map(p => p.place.name).filter(Boolean);

      const { data, error } = await supabase.functions.invoke("add-attractions", {
        body: {
          tripPlanId: currentTripId,
          language,
          destination,
          startDay: maxDay + 1,
          daysToAdd: 2,
          existingPlaceNames
        }
      });

      if (error) throw new Error(error.message);
      if (!data?.success) throw new Error(data?.error || 'Failed');

      await refetch();
      toast.success(t('attractionsAdded'));
    } catch (e: any) {
      console.error('Add attractions error:', e);
      toast.error(t('attractionsError'));
    } finally {
      setAddingAttractions(false);
    }
  }, [tripPlan, days, currentTripId, language, refetch, t]);

  // Open Add Places dialog for a specific day
  const handleOpenAddPlaces = useCallback((dayNumber: number) => {
    setAddPlacesDay(dayNumber);
    setAddPlacesDialogOpen(true);
  }, []);

  const handleConfirmAddPlaces = useCallback(async (categories: PlaceCategory[], count: number) => {
    if (!tripPlan || addPlacesDay === null) return;
    setAddingPlaces(true);
    try {
      const { data, error } = await supabase.functions.invoke("add-places-to-day", {
        body: {
          tripPlanId: currentTripId,
          dayNumber: addPlacesDay,
          categories,
          count,
          language,
        },
      });
      if (error) throw new Error(error.message);
      if (!data?.success) throw new Error(data?.error || "Failed");
      await refetch();
      toast.success(t("placesAdded"));
      setAddPlacesDialogOpen(false);
      setAddPlacesDay(null);
    } catch (e: any) {
      console.error("Add places error:", e);
      toast.error(t("addPlacesError"));
    } finally {
      setAddingPlaces(false);
    }
  }, [tripPlan, addPlacesDay, currentTripId, language, refetch, t]);

  const [extraDays, setExtraDays] = useState<number[]>([]);
  const allDays = [...new Set([...days, ...extraDays])].sort((a, b) => a - b);
  const displayDays = allDays.filter(d => eventsByDay[d]?.length > 0 || extraDays.includes(d));

  const seoName = localizedTripPlan?.name || tripPlan?.name || "Trip plan";
  const seoPlace = [tripPlan?.location?.city, tripPlan?.location?.country].filter(Boolean).join(", ");
  const seoDays = tripPlan?.total_days_planned || allDays.length || undefined;
  const seoDesc = (localizedTripPlan?.description || tripPlan?.description ||
    `${seoDays ? `${seoDays}-day ` : ""}itinerary${seoPlace ? ` for ${seoPlace}` : ""} with ${tripPlan?.places?.length ?? 0} places, maps and routes.`).slice(0, 160);
  const seoPath = `/plan/${currentTripId}`;
  const seoCover = tripPlan?.cover_photo || tripPlan?.photos?.[0] || tripPlan?.places?.find(p => p.place?.photos?.[0])?.place.photos[0];
  const seoJsonLd = tripPlan ? {
    "@context": "https://schema.org",
    "@type": "TouristTrip",
    name: seoName,
    description: seoDesc,
    url: `https://yourplanvia.com${seoPath}`,
    ...(seoCover ? { image: seoCover } : {}),
    provider: { "@type": "Organization", name: "planvia", url: "https://yourplanvia.com/" },
    ...(seoPlace ? { touristType: "Leisure", about: { "@type": "Place", name: seoPlace } } : {}),
    itinerary: {
      "@type": "ItemList",
      numberOfItems: tripPlan.places?.length ?? 0,
      itemListElement: (tripPlan.places || []).slice(0, 50).map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "TouristAttraction",
          name: p.place?.name,
          ...(p.place?.address ? { address: p.place.address } : {}),
          ...(p.place?.latitude ? { geo: { "@type": "GeoCoordinates", latitude: p.place.latitude, longitude: p.place.longitude } } : {}),
        },
      })),
    },
  } : undefined;

  return (
    <div className="min-h-screen bg-background">
      {tripPlan && (
        <PageHead
          title={`${seoName} — planvia`}
          description={seoDesc}
          path={seoPath}
          type="article"
          ogTitle={seoName}
          noindex={tripPlan.access === "TEMPORARY"}
          jsonLd={[seoJsonLd!, {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "planvia", item: "https://yourplanvia.com/" },
              { "@type": "ListItem", position: 2, name: "Plans", item: "https://yourplanvia.com/plans" },
              { "@type": "ListItem", position: 3, name: seoName, item: `https://yourplanvia.com${seoPath}` },
            ],
          }]}
        />
      )}
      <Header 
        title={isLoading ? undefined : localizedTripPlan?.name || tripPlan?.name}
        tripId={currentTripId}
        onRouteClick={handleRouteClick}
      />

      <main className="container mx-auto px-4 py-6 space-y-6">
        {/* Sticky inline progress strip while remaining days stream in */}
        <GenerationStickyBar visible={showStickyBar} />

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

        {/* Public/read-only banner with "Add to my plans" */}
        {tripPlan && !canEdit && tripPlan.access === "ALL" && (
          <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1">
              <p className="font-medium text-foreground">
                {language === "ru" ? "Общедоступный план — только просмотр"
                  : language === "es" ? "Plan público — solo lectura"
                  : "Public plan — read-only"}
              </p>
              <p className="text-sm text-muted-foreground mt-0.5">
                {language === "ru" ? "Чтобы редактировать этот план, добавьте его в свои."
                  : language === "es" ? "Para editar este plan, añádelo a los tuyos."
                  : "To edit this plan, add it to your own plans."}
              </p>
            </div>
            <Button onClick={handleClonePlan} disabled={cloning}>
              {cloning ? (language === "ru" ? "Добавляем..." : language === "es" ? "Añadiendo..." : "Adding...")
                : (language === "ru" ? "Добавить к себе" : language === "es" ? "Añadir a los míos" : "Add to my plans")}
            </Button>
          </div>
        )}

        {/* Editor (admin/owner-of-rights) viewing a public plan they don't own: offer personal copy */}
        {tripPlan && canEdit && !isOwner && currentUserId && tripPlan.access === "ALL" && (
          <div className="bg-muted/40 border border-border rounded-xl p-3 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1">
              <p className="text-sm text-foreground">
                {language === "ru" ? "Вы редактируете общедоступный план. Изменения увидят все."
                  : language === "es" ? "Estás editando un plan público. Los cambios serán visibles para todos."
                  : "You are editing a public plan. Changes will be visible to everyone."}
              </p>
            </div>
            <Button variant="outline" onClick={handleClonePlan} disabled={cloning}>
              {cloning ? (language === "ru" ? "Создаём копию..." : language === "es" ? "Creando copia..." : "Creating copy...")
                : (language === "ru" ? "Сделать личную копию" : language === "es" ? "Crear copia personal" : "Add a personal copy")}
            </Button>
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
            <AnimatePresence initial={false}>
              {displayDays.map((day) => (
                <motion.div
                  key={`day-${day}`}
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.35, ease: "easeOut" }}
                >
                  <TripDay
                    day={{
                      dayNumber: day,
                      events: eventsByDay[day] || [],
                    }}
                    onDeletePlace={canEdit ? handleDeletePlace : undefined}
                    onDeleteDay={canEdit ? handleDeleteDayRequest : undefined}
                    onAddPlaces={canEdit ? handleOpenAddPlaces : undefined}
                    canEdit={canEdit}
                  />

                </motion.div>
              ))}
            </AnimatePresence>
          </DragDropContext>
        )}

        {!isLoading && !error && canEdit && (
          <div className="space-y-3">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="w-full"
              onClick={handleAddDay}
            >
              <Card className="p-4 flex items-center justify-center gap-2 text-muted-foreground hover:text-primary transition-colors bg-card shadow-sm">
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
              <Card className="p-4 flex items-center justify-center gap-2 text-muted-foreground hover:text-primary transition-colors bg-card shadow-sm">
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

        {/* Flights to the plan's destination */}
        {!isLoading && !error && tripPlan && (
          <section className="pt-4 print:hidden">
            <div className="flex items-center gap-2 mb-1">
              <Plane className="h-5 w-5 text-primary" />
              <h2 className="text-lg font-semibold text-foreground">
                {language === "ru"
                  ? `Авиабилеты: ${localizedTripPlan?.name || tripPlan.name}`
                  : language === "es"
                  ? `Vuelos: ${localizedTripPlan?.name || tripPlan.name}`
                  : `Flights: ${localizedTripPlan?.name || tripPlan.name}`}
              </h2>
            </div>
            <p className="text-sm text-muted-foreground mb-4">
              {language === "ru"
                ? "Найдите и купите билеты в город вашей поездки через нашего партнёра."
                : language === "es"
                ? "Encuentra y compra billetes a la ciudad de tu viaje con nuestro socio."
                : "Find and book flights to your trip's city with our partner."}
            </p>
            <TravelpayoutsWidget
              key={`plan-flights-${language}-${flightDestination ?? "any"}`}
              src={flightWidgetUrl(language, flightDestination)}
              minHeight={520}
            />
          </section>
        )}
        {currentTripId && tripPlan && <PlanPlusTools planId={currentTripId} plan={tripPlan} />}
        {currentTripId && tripPlan && <div id="plan-concierge" className="print:hidden"><PlanConcierge planId={currentTripId} /></div>}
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

      {/* Add places to specific day dialog */}
      <AddPlacesDialog
        open={addPlacesDialogOpen}
        onOpenChange={(v) => { if (!addingPlaces) { setAddPlacesDialogOpen(v); if (!v) setAddPlacesDay(null); } }}
        dayNumber={addPlacesDay ?? 0}
        loading={addingPlaces}
        onConfirm={handleConfirmAddPlaces}
      />

      {/* Fullscreen overlay during initial generation (before first batch) */}
      <GenerationOverlay visible={showOverlay} />
    </div>
  );
};

export default Index;
