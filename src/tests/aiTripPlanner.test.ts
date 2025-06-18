
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { aiTripPlannerService, TripFilters } from '@/services/aiTripPlannerService';
import { supabase } from '@/integrations/supabase/client';

// Mock Supabase
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: {
      invoke: vi.fn()
    }
  }
}));

describe('AI Trip Planner Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('generateTripPlan', () => {
    it('should generate trip plan with destinations formatted correctly', async () => {
      const mockResponse = {
        success: true,
        content: {
          type: 'plan',
          multilingual: {
            ru: { title: 'Тест план', description: 'Описание' },
            en: { title: 'Test plan', description: 'Description' },
            es: { title: 'Plan de prueba', description: 'Descripción' }
          },
          data: [
            {
              day: 1,
              places: [
                {
                  name: 'Test Place',
                  address: 'Test Address',
                  latitude: 55.7558,
                  longitude: 37.6176,
                  description: 'Test description',
                  multilingual: {
                    ru: { title: 'Тестовое место', description: 'Описание' },
                    en: { title: 'Test Place', description: 'Description' },
                    es: { title: 'Lugar de prueba', description: 'Descripción' }
                  }
                }
              ]
            }
          ]
        },
        tripPlanId: 'test-trip-id'
      };

      (supabase.functions.invoke as any).mockResolvedValue({
        data: mockResponse,
        error: null
      });

      const filters: TripFilters = {
        destinations: ['paris, france'],
        activities: ['culture'],
        duration: ['week'],
        budget: ['midrange']
      };

      const result = await aiTripPlannerService.generateTripPlan(filters);

      expect(result.success).toBe(true);
      expect(result.tripPlanId).toBe('test-trip-id');
      expect(supabase.functions.invoke).toHaveBeenCalledWith('ai-trip-planner', {
        body: {
          filters: {
            destinations: 'Paris (France)',
            activities: ['culture'],
            duration: ['week'],
            budget: ['midrange']
          },
          aiModel: 'dashscope'
        }
      });
    });

    it('should handle multiple destinations correctly', async () => {
      const mockResponse = { success: true, content: {}, tripPlanId: 'test-id' };
      (supabase.functions.invoke as any).mockResolvedValue({
        data: mockResponse,
        error: null
      });

      const filters: TripFilters = {
        destinations: ['tokyo, japan', 'osaka, japan', 'france'],
        activities: ['culture', 'food'],
        duration: ['twoweeks'],
        budget: ['luxury']
      };

      await aiTripPlannerService.generateTripPlan(filters);

      expect(supabase.functions.invoke).toHaveBeenCalledWith('ai-trip-planner', {
        body: {
          filters: {
            destinations: 'Tokyo (Japan), Osaka (Japan), france',
            activities: ['culture', 'food'],
            duration: ['twoweeks'],
            budget: ['luxury']
          },
          aiModel: 'dashscope'
        }
      });
    });

    it('should handle edge function errors', async () => {
      (supabase.functions.invoke as any).mockResolvedValue({
        data: null,
        error: { message: 'API Error' }
      });

      const filters: TripFilters = {
        destinations: ['paris, france'],
        activities: ['culture'],
        duration: ['week'],
        budget: ['midrange']
      };

      const result = await aiTripPlannerService.generateTripPlan(filters);

      expect(result.success).toBe(false);
      expect(result.error).toBe('API Error');
    });

    it('should validate structured trip plan correctly', () => {
      const validPlan = {
        type: 'plan',
        data: [{ day: 1, places: [] }],
        multilingual: {
          ru: { title: 'Test', description: 'Test' },
          en: { title: 'Test', description: 'Test' },
          es: { title: 'Test', description: 'Test' }
        }
      };

      const invalidPlan = {
        type: 'text',
        content: 'Some text'
      };

      expect(aiTripPlannerService.isStructuredTripPlan(validPlan)).toBe(true);
      expect(aiTripPlannerService.isStructuredTripPlan(invalidPlan)).toBe(false);
    });
  });
});
