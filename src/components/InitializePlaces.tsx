
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

const placeQueries = [
  {
    query: "Готический квартал Барселона",
    location: { lat: 41.383333, lng: 2.176944 }
  },
  {
    query: "Кафедральный собор Барселоны",
    location: { lat: 41.383889, lng: 2.176389 }
  },
  {
    query: "Санта-Мария-дель-Пи Барселона",
    location: { lat: 41.381667, lng: 2.173889 }
  },
  {
    query: "Дом Бальо Барселона",
    location: { lat: 41.391667, lng: 2.165000 }
  },
  {
    query: "Дом Мила Барселона",
    location: { lat: 41.395278, lng: 2.161944 }
  },
  {
    query: "Дом Висенс Барселона",
    location: { lat: 41.403889, lng: 2.150278 }
  }
];

// Функция для обновления мест
export const updatePlaces = async () => {
  try {
    console.log('Starting places update...');
    
    // Отправляем массив запросов в edge function
    const { data: searchResult, error: searchError } = await supabase.functions.invoke('search-places', {
      body: { queries: placeQueries }
    });

    if (searchError) {
      console.error('Error searching places:', searchError);
      toast.error('Ошибка при обновлении мест');
      return;
    }

    if (!searchResult?.places?.length) {
      console.warn('No places found');
      toast.warning('Места не найдены');
      return;
    }

    console.log('Places updated successfully:', searchResult.places);
    toast.success('Места успешно обновлены');
    
  } catch (error) {
    console.error('Error updating places:', error);
    toast.error('Ошибка при обновлении мест');
  }
};

// Сразу вызываем функцию обновления при импорте модуля
updatePlaces();

export default updatePlaces;
