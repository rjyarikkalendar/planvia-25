
import { tripPlansApi } from './tripPlansApi';
import { placesApi } from './placesApi';
import { tripPlanPlacesApi } from './tripPlanPlacesApi';
export * from './types';

// Единая точка входа для всех API
export const api = {
  tripPlans: tripPlansApi,
  places: placesApi,
  tripPlanPlaces: tripPlanPlacesApi,
};

export { tripPlansApi, placesApi, tripPlanPlacesApi };
