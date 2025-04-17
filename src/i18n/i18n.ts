
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

// Initialize i18next
i18n
  .use(initReactI18next)
  .init({
    resources: {
      en: {
        translation: {
          // General
          day: 'day',
          days: 'days',
          addDay: 'Add day',
          routeDetails: 'Route details',
          hideDetails: 'Hide details',
          run: 'Run',
          update: 'Update',
          
          // Trip plan related
          tripPlan: 'Trip plan',
          newTrip: 'New trip',
          editTrip: 'Edit trip',
          deleteTrip: 'Delete trip',
          
          // Places
          address: 'Address',
          rating: 'Rating',
          phone: 'Phone',
          website: 'Website',
          
          // Navigation
          plan: 'Plan',
          route: 'Route',
          places: 'Places',
          
          // Actions
          save: 'Save',
          cancel: 'Cancel',
          delete: 'Delete',
          edit: 'Edit',
          add: 'Add'
        }
      },
      es: {
        translation: {
          // General
          day: 'día',
          days: 'días',
          addDay: 'Añadir día',
          routeDetails: 'Detalles de ruta',
          hideDetails: 'Ocultar detalles',
          run: 'Ejecutar',
          update: 'Actualizar',
          
          // Trip plan related
          tripPlan: 'Plan de viaje',
          newTrip: 'Nuevo viaje',
          editTrip: 'Editar viaje',
          deleteTrip: 'Eliminar viaje',
          
          // Places
          address: 'Dirección',
          rating: 'Calificación',
          phone: 'Teléfono',
          website: 'Sitio web',
          
          // Navigation
          plan: 'Plan',
          route: 'Ruta',
          places: 'Lugares',
          
          // Actions
          save: 'Guardar',
          cancel: 'Cancelar',
          delete: 'Eliminar',
          edit: 'Editar',
          add: 'Añadir'
        }
      },
      ru: {
        translation: {
          // General
          day: 'день',
          days: 'дней',
          addDay: 'Добавить день',
          routeDetails: 'Детали маршрута',
          hideDetails: 'Скрыть детали',
          run: 'Запустить',
          update: 'Обновить',
          
          // Trip plan related
          tripPlan: 'План поездки',
          newTrip: 'Новая поездка',
          editTrip: 'Редактировать поездку',
          deleteTrip: 'Удалить поездку',
          
          // Places
          address: 'Адрес',
          rating: 'Рейтинг',
          phone: 'Телефон',
          website: 'Веб-сайт',
          
          // Navigation
          plan: 'План',
          route: 'Маршрут',
          places: 'Места',
          
          // Actions
          save: 'Сохранить',
          cancel: 'Отмена',
          delete: 'Удалить',
          edit: 'Редактировать',
          add: 'Добавить'
        }
      }
    },
    lng: 'ru',
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false
    },
    parseMissingKeyHandler: (key) => {
      console.warn(`Missing translation key: ${key}`);
      return key;
    },
    react: {
      useSuspense: false
    }
  });

export default i18n;
