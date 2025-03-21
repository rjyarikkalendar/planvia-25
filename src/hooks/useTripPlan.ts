
import { useQuery } from "@tanstack/react-query";
import { tripApiService } from "@/api/tripApiService";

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
      return await tripApiService.getFullTripPlan(tripPlanId);
    }
  });
};
