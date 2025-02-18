
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { tripData } from "@/data/tripData";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";

const InitializePlaces = () => {
  const [isInitializing, setIsInitializing] = useState(false);

  const initializePlaces = async () => {
    setIsInitializing(true);
    try {
      // Проходим по всем местам в tripData
      for (const event of tripData.events) {
        // Ищем место через Google Places API
        const { data: searchResult, error: searchError } = await supabase.functions.invoke('search-places', {
          body: {
            query: `${event.name} ${event.adress}`,
            location: {
              lat: event.latitude,
              lng: event.langitude
            }
          }
        });

        if (searchError) {
          console.error('Error searching place:', searchError);
          toast.error(`Ошибка при поиске места ${event.name}`);
          continue;
        }

        if (searchResult?.places?.length > 0) {
          console.log(`Place ${event.name} saved successfully`);
          toast.success(`Место "${event.name}" сохранено`);
        } else {
          console.warn(`No places found for ${event.name}`);
          toast.warning(`Место "${event.name}" не найдено`);
        }
      }
    } catch (error) {
      console.error('Error initializing places:', error);
      toast.error('Ошибка при инициализации мест');
    } finally {
      setIsInitializing(false);
    }
  };

  useEffect(() => {
    // Проверяем, есть ли уже места в базе
    const checkExistingPlaces = async () => {
      const { count } = await supabase
        .from('places')
        .select('*', { count: 'exact', head: true });

      if (count === 0) {
        // Если мест нет, запускаем инициализацию
        initializePlaces();
      }
    };

    checkExistingPlaces();
  }, []);

  return (
    <div className="fixed bottom-4 right-4 z-50">
      <Button 
        variant="outline"
        size="sm"
        onClick={initializePlaces}
        disabled={isInitializing}
        className="bg-white shadow-md"
      >
        <RefreshCw className={`h-4 w-4 mr-2 ${isInitializing ? 'animate-spin' : ''}`} />
        {isInitializing ? 'Обновление...' : 'Обновить места'}
      </Button>
    </div>
  );
};

export default InitializePlaces;
