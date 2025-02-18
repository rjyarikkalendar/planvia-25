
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
      // Формируем массив запросов для всех мест
      const queries = tripData.events.map(event => ({
        query: `${event.name} ${event.adress}`,
        location: {
          lat: event.latitude,
          lng: event.langitude
        }
      }));

      // Отправляем массив запросов
      const { data: searchResult, error: searchError } = await supabase.functions.invoke('search-places', {
        body: { queries }
      });

      if (searchError) {
        console.error('Error searching places:', searchError);
        toast.error('Ошибка при поиске мест');
        return;
      }

      if (searchResult?.places?.length > 0) {
        // Теперь привяжем места к плану
        const tripPlan = tripData.plan;
        
        // Создаем план поездки, если он еще не существует
        const { data: plan, error: planError } = await supabase
          .from('trip_plans')
          .upsert({
            id: '11111111-1111-1111-1111-111111111111',
            name: tripPlan.name,
            description: 'Тестовый план поездки по Барселоне'
          })
          .select()
          .single();

        if (planError) {
          console.error('Error creating trip plan:', planError);
          toast.error('Ошибка при создании плана поездки');
          return;
        }

        // Связываем места с планом
        const planPlaces = searchResult.places.map((place: any, index: number) => ({
          trip_plan_id: plan.id,
          place_id: place.id,
          day_number: index < 3 ? 1 : 2, // Первые 3 места - день 1, остальные - день 2
          order_number: index < 3 ? index + 1 : index - 2 // Порядковый номер в дне
        }));

        const { error: linkError } = await supabase
          .from('trip_plan_places')
          .upsert(planPlaces, {
            onConflict: 'trip_plan_id,place_id'
          });

        if (linkError) {
          console.error('Error linking places to plan:', linkError);
          toast.error('Ошибка при привязке мест к плану');
          return;
        }

        console.log('Places initialized successfully');
        toast.success('Места успешно обновлены');
      } else {
        console.warn('No places found');
        toast.warning('Места не найдены');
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
