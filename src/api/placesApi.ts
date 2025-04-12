
import { BaseApi } from './baseApi';
import { PlaceCreateRequest, PlaceUpdateRequest, ApiResponse } from './types';
import { Place } from '@/hooks/useTripPlan';

export class PlacesApi extends BaseApi {
  constructor() {
    super('places');
  }

  // Переопределение методов с типами для Place
  async getAll(): Promise<ApiResponse<Place[]>> {
    return super.getAll<Place>();
  }

  async getById(id: string): Promise<ApiResponse<Place>> {
    return super.getById<Place>(id);
  }

  async create(place: PlaceCreateRequest): Promise<ApiResponse<Place>> {
    return super.create<Place, PlaceCreateRequest>(place);
  }

  async update(id: string, place: PlaceUpdateRequest): Promise<ApiResponse<Place>> {
    return super.update<Place, PlaceUpdateRequest>(id, place);
  }
}

export const placesApi = new PlacesApi();
