import { motion } from "framer-motion";
import { useParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Play, Plus } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import TripDay from "@/components/TripDay";
import { useTripPlan } from "@/hooks/useTripPlan";
import { Skeleton } from "@/components/ui/skeleton";
import { UpdatePlacesButton } from "@/components/InitializePlaces";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { tripApiService } from "@/api/tripApiService";
import { supabase } from "@/integrations/supabase/client";
import Header from "@/components/Header";

const DEMO_TRIP_ID = '11111111-1111-1111-1111-111111111111';

const Index = () => {
  const { tripId } = useParams();
  const currentTripId = tripId || DEMO_TRIP_ID;
  const { data: tripPlan, isLoading, error, refetch } = useTripPlan(currentTripId);
  const queryClient = useQueryClient();

  const handleRunProcessPlace = async () => {
    try {
      if (!tripPlan || !tripPlan.places || tripPlan.places.length === 0) {
        toast.error("Нет мест для обработки в текущем плане");
        return;
      }
      
      const toastId = toast.loading(`Начинаем обработку мест...`);
      
      const place_ids = tripPlan.places.map(place => place.place.id);
      
      toast.loading(`Обработка ${place_ids.length} мест...`, { id: toastId });
      
      const { data, error } = await supabase.functions.invoke('search-places', {
        body: { place_ids }
      });
      
      if (error) {
        toast.dismiss(toastId);
        toast.error(`Ошибка: ${error.message}`);
        console.error("Ошибка при вызове функции:", error);
        return;
      }
      
      console.log("Результат выполнения функции:", data);
      
      await queryClient.invalidateQueries({ queryKey: ['tripPlan'] });
      const result = await refetch();
      
      toast.dismiss(toastId);
      
      if (result.data) {
        toast.success(`Места успешно обновлены! Обновлено: ${data.places?.length || 0} мест`);
      } else {
        toast.error("Не удалось обновить данные");
      }
      
    } catch (e) {
      toast.error(`Ошибка: ${e.message}`);
      console.error("Ошибка при вызове функции:", e);
    }
  };

  const handleAddDay = async () => {
    try {
      if (!tripPlan || !tripPlan.places) {
        toast.error("Не удалось получить данные о текущем плане");
        return;
      }

      const days = tripPlan.places.map(place => place.day_number);
      const nextDayNumber = days.length > 0 ? Math.max(...days) + 1 : 1;
      
      toast.loading("Добавление нового дня...");
      
      await queryClient.invalidateQueries({ queryKey: ['tripPlan'] });
      await refetch();
      
      toast.success(`День ${nextDayNumber} успешно добавлен`);
    } catch (e) {
      toast.error(`Ошибка при добавлении дня: ${e.message}`);
      console.error("Ошибка при добавлении дня:", e);
    }
  };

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
      <Header 
        title={isLoading ? undefined : tripPlan?.name}
        rightContent={
          <>
            <Button 
              variant="outline" 
              size="sm"
              onClick={handleRunProcessPlace}
              className="text-[#FF7F51] border-[#FF7F51] hover:bg-[#FF7F51]/10"
            >
              <Play className="h-4 w-4" />
              <span>Запустить</span>
            </Button>
            <UpdatePlacesButton />
          </>
        }
      />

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
