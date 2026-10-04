
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";

const placeQueries = [
  {
    query: "Готический квартал Барселона",
    location: { lat: 41.3839, lng: 2.1763 }
  },
  {
    query: "Кафедральный собор Барселоны",
    location: { lat: 41.384, lng: 2.1765 }
  },
  {
    query: "Санта-Мария-дель-Пи Барселона",
    location: { lat: 41.3813, lng: 2.173 }
  },
  {
    query: "Дом Бальо Барселона",
    location: { lat: 41.3917, lng: 2.1649 }
  },
  {
    query: "Дом Мила Барселона",
    location: { lat: 41.3954, lng: 2.1622 }
  },
  {
    query: "Дом Висенс Барселона",
    location: { lat: 41.4036, lng: 2.1568 }
  }
];

// Функция для обновления мест
export const UpdatePlacesButton = () => {
  const queryClient = useQueryClient();

  const updatePlaces = async () => {
    try {
      console.log('Starting places update...');
      
      // Отправляем массив запросов в edge function
      const { data: searchResult, error: searchError } = await supabase.functions.invoke('search-places', {
        body: { queries: placeQueries }
      });

      if (searchError) {
        console.error('Error searching places:', searchError);
        toast.error('Failed to update places');
        return;
      }

      if (!searchResult?.places?.length) {
        console.warn('No places found');
        toast.warning('No places found');
        return;
      }

      console.log('Places updated successfully:', searchResult.places);
      
      // Инвалидируем кеш, чтобы получить свежие данные
      await queryClient.invalidateQueries({ queryKey: ['tripPlan'] });
      
      toast.success('Places updated successfully');
      
    } catch (error) {
      console.error('Error updating places:', error);
      toast.error('Failed to update places');
    }
  };

  return (
    <Button 
      variant="ghost" 
      size="icon" 
      className="text-foreground"
      onClick={updatePlaces}
    >
      <RefreshCw className="h-5 w-5" />
    </Button>
  );
};

export default UpdatePlacesButton;
