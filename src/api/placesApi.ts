
import { BaseApi } from './baseApi';
import { PlaceCreateRequest, PlaceUpdateRequest } from './types';
import { Place } from '@/hooks/useTripPlan';

export class PlacesApi extends BaseApi<Place, PlaceCreateRequest, PlaceUpdateRequest> {
  constructor() {
    super('places');
  }
}

export const placesApi = new PlacesApi();
