
export { tripPlansApi } from './tripPlansApi';
export { placesApi } from './placesApi';
export { tripPlanPlacesApi } from './tripPlanPlacesApi';
export * from './types';

// Единая точка входа для всех API
export const api = {
  tripPlans: tripPlansApi,
  places: placesApi,
  tripPlanPlaces: tripPlanPlacesApi,
};
