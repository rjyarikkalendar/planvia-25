
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface Place {
  id: string;
  name: string;
  address: string;
  photos: string[];
  description?: string;
  latitude: number;
  longitude: number;
  rating?: number;
  phone?: string;
  website?: string;
  types?: string[];
}

export interface TripPlanPlace {
  id: string;
  day_number: number;
  order_number: number;
  place: Place;
}

export interface TripPlan {
  id: string;
  name: string;
  description?: string;
  places: TripPlanPlace[];
}

export const useTripPlan = (tripPlanId: string) => {
  return useQuery({
    queryKey: ['tripPlan', tripPlanId],
    queryFn: async (): Promise<TripPlan> => {
      // Получаем информацию о плане
      const { data: tripPlan, error: tripError } = await supabase
        .from('trip_plans')
        .select('*')
        .eq('id', tripPlanId)
        .single();

      if (tripError) throw tripError;

      // Получаем все места этого плана
      const { data: planPlaces, error: placesError } = await supabase
        .from('trip_plan_places')
        .select(`
          id,
          day_number,
          order_number,
          place:places (
            id,
            name,
            address,
            photos,
            latitude,
            longitude,
            rating,
            phone,
            website,
            types
          )
        `)
        .eq('trip_plan_id', tripPlanId)
        .order('day_number')
        .order('order_number');

      if (placesError) throw placesError;

      return {
        ...tripPlan,
        places: planPlaces as TripPlanPlace[]
      };
    }
  });
};
