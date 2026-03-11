import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useParams, useNavigate } from "react-router-dom";
import { Play, Plus, AlertTriangle, Clock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import TripDay from "@/components/TripDay";
import { useTripPlan } from "@/hooks/useTripPlan";
import { Skeleton } from "@/components/ui/skeleton";
import { UpdatePlacesButton } from "@/components/InitializePlaces";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import Header from "@/components/Header";
import { useLanguage } from "@/i18n";
import { useLocalizedContent } from "@/hooks/useLocalizedContent";

const DEMO_TRIP_ID = '11111111-1111-1111-1111-111111111111';

const Index = () => {
  const { tripId } = useParams();
  const navigate = useNavigate();
  const currentTripId = tripId || DEMO_TRIP_ID;
  const { data: tripPlan, isLoading, error, refetch } = useTripPlan(currentTripId);
  const queryClient = useQueryClient();
  const { t, language } = useLanguage();
  const localizedTripPlan = useLocalizedContent(tripPlan);

  const handleRouteClick = () => {
    navigate(`/route/${currentTripId}`, { state: { tripId: currentTripId } });
  };

  const handleRunProcessPlace = async () => {
    try {
      if (!tripPlan || !tripPlan.places || tripPlan.places.length === 0) {
        toast.error(t("Нет мест для обработки в текущем плане"));
        return;
      }
      
      const toastId = toast.loading(t("Начинаем обработку мест..."));
      
      const place_ids = tripPlan.places.map(place => place.place.id);
      
      toast.loading(t("Обработка {count} мест...").replace("{count}", place_ids.length.toString()), { id: toastId });
      
      const { data, error } = await supabase.functions.invoke('search-places', {
        body: { 
          place_ids,
          languages: ['ru', 'en', 'es'] // Add supported languages array
        }
      });
      
      if (error) {
        toast.dismiss(toastId);
        toast.error(t("Ошибка: {message}").replace("{message}", error.message));
        console.error("Ошибка при вызове функции:", error);
        return;
      }
      
      console.log("Результат выполнения функции:", data);
      
      await queryClient.invalidateQueries({ queryKey: ['tripPlan'] });
      const result = await refetch();
      
      toast.dismiss(toastId);
      
      if (result.data) {
        toast.success(t("Места успешно обновлены! Обновлено: {count} мест").replace("{count}", data.places?.length || 0));
      } else {
        toast.error(t("Не удалось обновить данные"));
      }
      
    } catch (e) {
      toast.error(t("Ошибка: {message}").replace("{message}", e.message));
      console.error("Ошибка при вызове функции:", e);
    }
  };

  const handleAddDay = async () => {
    try {
      if (!tripPlan || !tripPlan.places) {
        toast.error(t("Не удалось получить данные о текущем плане"));
        return;
      }

      const days = tripPlan.places.map(place => place.day_number);
      const nextDayNumber = days.length > 0 ? Math.max(...days) + 1 : 1;
      
      toast.loading(t("Добавление нового дня..."));
      
      await queryClient.invalidateQueries({ queryKey: ['tripPlan'] });
      await refetch();
      
      toast.success(t("День {day} ��спешно добавлен").replace("{day}", nextDayNumber.toString()));
    } catch (e) {
      toast.error(t("Ошибка при добавлении дня: {message}").replace("{message}", e.message));
      console.error("Ошибка при добавлении дня:", e);
    }
  };

  const eventsByDay = localizedTripPlan?.places.reduce((acc, place) => {
    // Don't call hooks here - use localizeContent from useLanguage instead
    const ml = place.place.multilingual;
    const lang = (typeof window !== 'undefined' && localStorage.getItem('i18nextLng')) || 'en';
    const translation: any = ml?.[lang] || ml?.['en'] || {};
    
    if (!acc[place.day_number]) {
      acc[place.day_number] = [];
    }
    
    acc[place.day_number].push({
      id: place.id,
      name: translation?.name || place.place.name,
      description: translation?.description || place.place.description || '',
      adress: translation?.address || place.place.address,
      images: place.place.photos || [],
      multilingual: place.place.multilingual
    });
    
    return acc;
  }, {} as Record<number, any[]>) || {};

  const days = Object.keys(eventsByDay).map(Number);

  return (
    <div className="min-h-screen bg-[#D3E4FD1A]">
      <Header 
        title={isLoading ? undefined : localizedTripPlan?.name || tripPlan?.name}
        rightContent={
          <>
            <Button 
              variant="outline" 
              size="sm"
              onClick={handleRunProcessPlace}
              className="text-[#FF7F51] border-[#FF7F51] hover:bg-[#FF7F51]/10"
            >
              <Play className="h-4 w-4" />
              <span>{t('run')}</span>
            </Button>
            <UpdatePlacesButton />
          </>
        }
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
          <>
            {days.map((day) => (
              <TripDay 
                key={`day-${day}-${Date.now()}`} 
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
              onClick={handleAddDay}
            >
              <Card className="p-4 flex items-center justify-center gap-2 text-[#8B8B8B] hover:text-[#FF7F51] transition-colors bg-white shadow-sm">
                <Plus className="h-5 w-5" />
                <span className="font-medium">{t('addDay')}</span>
              </Card>
            </motion.button>
          </>
        )}
      </main>
    </div>
  );
};

export default Index;
