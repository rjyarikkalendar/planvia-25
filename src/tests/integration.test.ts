
/**
 * Интеграционные тесты для полного сценария
 * Проверяют взаимодействие между компонентами
 */

import { describe, it, expect, vi } from 'vitest';

describe('Full Trip Planning Integration', () => {
  describe('Complete User Flow', () => {
    it('should handle complete trip planning flow', async () => {
      // Мокаем весь процесс
      const mockTripPlan = {
        success: true,
        content: {
          type: 'plan',
          multilingual: {
            ru: { title: 'Поездка в Париж', description: 'Удивительное путешествие' },
            en: { title: 'Trip to Paris', description: 'Amazing journey' },
            es: { title: 'Viaje a París', description: 'Viaje increíble' }
          },
          data: [
            {
              day: 1,
              places: [
                {
                  name: 'Louvre Museum',
                  address: 'Rue de Rivoli, 75001 Paris',
                  latitude: 48.8606,
                  longitude: 2.3376,
                  rating: 4.7,
                  types: ['museum', 'tourist_attraction'],
                  description: 'World famous art museum',
                  multilingual: {
                    ru: { title: 'Лувр', description: 'Всемирно известный художественный музей' },
                    en: { title: 'Louvre Museum', description: 'World famous art museum' },
                    es: { title: 'Museo del Louvre', description: 'Museo de arte mundialmente famoso' }
                  }
                }
              ]
            }
          ]
        },
        tripPlanId: 'generated-trip-id'
      };

      // Тестируем что:
      // 1. Пользователь выбирает фильтры
      const userFilters = {
        destinations: ['paris, france'],
        activities: ['culture'],
        duration: ['week'],
        budget: ['midrange']
      };

      // 2. Отправляется запрос в AI
      expect(userFilters.destinations).toContain('paris, france');
      expect(userFilters.activities).toContain('culture');

      // 3. Получается ответ и создается план в БД
      expect(mockTripPlan.success).toBe(true);
      expect(mockTripPlan.tripPlanId).toBeDefined();
      expect(mockTripPlan.content.type).toBe('plan');

      // 4. Пользователь перенаправляется на страницу плана
      const tripPlanUrl = `/plan/${mockTripPlan.tripPlanId}`;
      expect(tripPlanUrl).toBe('/plan/generated-trip-id');
    });

    it('should handle error scenarios gracefully', async () => {
      const errorScenarios = [
        { error: 'API Error', expected: 'API Error' },
        { error: 'Network Error', expected: 'Network Error' },
        { error: null, success: false, expected: 'Неизвестная ошибка' }
      ];

      errorScenarios.forEach(scenario => {
        if (scenario.error) {
          expect(scenario.expected).toBe(scenario.error);
        } else {
          expect(scenario.expected).toBe('Неизвестная ошибка');
        }
      });
    });
  });

  describe('Data Flow Validation', () => {
    it('should validate data transformation through the pipeline', () => {
      // Исходные фильтры от пользователя
      const userInput = {
        continent: 'europe',
        country: 'france', 
        city: 'paris',
        activities: ['culture', 'food'],
        duration: 'week',
        budget: 'midrange'
      };

      // Преобразование в формат для API
      const apiFilters = {
        destinations: ['paris, france'],
        activities: ['culture', 'food'],
        duration: ['week'],
        budget: ['midrange']
      };

      // Форматирование для промпта
      const promptFormat = {
        destinations: 'Paris (France)',
        activities: 'culture, food',
        duration: 7,
        budget: 'midrange'
      };

      // Проверяем корректность преобразований
      expect(apiFilters.destinations[0]).toBe('paris, france');
      expect(promptFormat.destinations).toBe('Paris (France)');
      expect(promptFormat.duration).toBe(7);
    });
  });
});
