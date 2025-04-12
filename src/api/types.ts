
// Базовые интерфейсы для запросов и ответов
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// Типы для Trip Plans
export interface TripPlanCreateRequest {
  name: string;
  description?: string;
}

export interface TripPlanUpdateRequest {
  name?: string;
  description?: string;
}

// Типы для Places
export interface PlaceCreateRequest {
  name: string;
  address?: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  photos?: string[];
  rating?: number;
  phone?: string;
  website?: string;
  types?: string[];
  google_place_id?: string;
}

export interface PlaceUpdateRequest {
  name?: string;
  address?: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  photos?: string[];
  rating?: number;
  phone?: string;
  website?: string;
  types?: string[];
  google_place_id?: string;
}

// Типы для Trip Plan Places
export interface TripPlanPlaceCreateRequest {
  trip_plan_id: string;
  place_id: string;
  day_number: number;
  order_number: number;
}

export interface TripPlanPlaceUpdateRequest {
  day_number?: number;
  order_number?: number;
  place_id?: string;
  trip_plan_id?: string;
}
