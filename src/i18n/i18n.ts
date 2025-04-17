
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
          day: 'Day',
          days: 'Days',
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
          exploreWorld: 'Explore the World',
          planTravel: 'Plan Your Perfect Journey',
          createTripPlan: 'Create Trip Plan',
          createPlanWithAI: 'Create Plan with AI',
          myTripPlans: 'My Trip Plans',
          popularDestinations: 'Popular Destinations',
          
          // Creating and editing plans
          createNewPlan: 'Create New Plan',
          enterPlanDetails: 'Enter the details for your new trip plan',
          planName: 'Plan Name',
          enterPlanName: 'Enter plan name',
          planDescription: 'Description',
          enterPlanDescription: 'Enter plan description (optional)',
          creating: 'Creating...',
          create: 'Create',
          saving: 'Saving...',
          save: 'Save',
          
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
          cancel: 'Cancel',
          delete: 'Delete',
          edit: 'Edit',
          add: 'Add',
          tryAgain: 'Try Again',
          
          // Messages
          noTripPlansYet: 'No trip plans yet',
          createYourFirstPlan: 'Create your first travel plan to get started',
          errorLoadingPlans: 'Error loading plans',
          planNameRequired: 'Plan name is required',
          planCreatedSuccess: 'Plan created successfully',
          errorCreatingPlan: 'Error creating plan',
          planUpdatedSuccess: 'Plan updated successfully',
          errorUpdatingPlan: 'Error updating plan',
          planDeletedSuccess: 'Plan deleted successfully',
          errorDeletingPlan: 'Error deleting plan',
          
          // Russian texts that were showing as keys
          'Нет мест для обработки в текущем плане': 'No places to process in the current plan',
          'Начинаем обработку мест...': 'Starting to process places...',
          'Обработка {count} мест...': 'Processing {count} places...',
          'Ошибка: {message}': 'Error: {message}',
          'Места успешно обновлены! Обновлено: {count} мест': 'Places successfully updated! Updated: {count} places',
          'Не удалось обновить данные': 'Failed to update data',
          'Не удалось получить данные о текущем плане': 'Failed to get data about current plan',
          'Добавление нового дня...': 'Adding a new day...',
          'День {day} успешно добавлен': 'Day {day} successfully added',
          'Ошибка при добавлении дня: {message}': 'Error adding day: {message}',
          'Произошла ошибка при загрузке данных': 'An error occurred while loading data'
        }
      },
      es: {
        translation: {
          // General
          day: 'Día',
          days: 'Días',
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
          exploreWorld: 'Explora el Mundo',
          planTravel: 'Planifica tu Viaje Perfecto',
          createTripPlan: 'Crear Plan de Viaje',
          createPlanWithAI: 'Crear Plan con IA',
          myTripPlans: 'Mis Planes de Viaje',
          popularDestinations: 'Destinos Populares',
          
          // Creating and editing plans
          createNewPlan: 'Crear Nuevo Plan',
          enterPlanDetails: 'Ingresa los detalles de tu nuevo plan de viaje',
          planName: 'Nombre del Plan',
          enterPlanName: 'Ingresa el nombre del plan',
          planDescription: 'Descripción',
          enterPlanDescription: 'Ingresa la descripción (opcional)',
          creating: 'Creando...',
          create: 'Crear',
          saving: 'Guardando...',
          save: 'Guardar',
          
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
          cancel: 'Cancelar',
          delete: 'Eliminar',
          edit: 'Editar',
          add: 'Añadir',
          tryAgain: 'Intentar de nuevo',
          
          // Messages
          noTripPlansYet: 'Aún no hay planes de viaje',
          createYourFirstPlan: 'Crea tu primer plan de viaje para comenzar',
          errorLoadingPlans: 'Error al cargar los planes',
          planNameRequired: 'El nombre del plan es requerido',
          planCreatedSuccess: 'Plan creado exitosamente',
          errorCreatingPlan: 'Error al crear el plan',
          planUpdatedSuccess: 'Plan actualizado exitosamente',
          errorUpdatingPlan: 'Error al actualizar el plan',
          planDeletedSuccess: 'Plan eliminado exitosamente',
          errorDeletingPlan: 'Error al eliminar el plan',
          
          // Russian texts translated to Spanish
          'Нет мест для обработки в текущем плане': 'No hay lugares para procesar en el plan actual',
          'Начинаем обработку мест...': 'Comenzando a procesar lugares...',
          'Обработка {count} мест...': 'Procesando {count} lugares...',
          'Ошибка: {message}': 'Error: {message}',
          'Места успешно обновлены! Обновлено: {count} мест': '¡Lugares actualizados con éxito! Actualizado: {count} lugares',
          'Не удалось обновить данные': 'No se pudieron actualizar los datos',
          'Не удалось получить данные о текущем плане': 'No se pudieron obtener datos sobre el plan actual',
          'Добавление нового дня...': 'Añadiendo un nuevo día...',
          'День {day} успешно добавлен': 'Día {day} añadido con éxito',
          'Ошибка при добавлении дня: {message}': 'Error al añadir día: {message}',
          'Произошла ошибка при загрузке данных': 'Se produjo un error al cargar los datos'
        }
      },
      ru: {
        translation: {
          // General
          day: 'День',
          days: 'Дней',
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
          exploreWorld: 'Исследуйте Мир',
          planTravel: 'Спланируйте Идеальное Путешествие',
          createTripPlan: 'Создать План Поездки',
          createPlanWithAI: 'Создать План с ИИ',
          myTripPlans: 'Мои Планы Поездок',
          popularDestinations: 'Популярные Направления',
          
          // Creating and editing plans
          createNewPlan: 'Создать Новый План',
          enterPlanDetails: 'Введите детали вашего нового плана поездки',
          planName: 'Название Плана',
          enterPlanName: 'Введите название плана',
          planDescription: 'Описание',
          enterPlanDescription: 'Введите описание (необязательно)',
          creating: 'Создание...',
          create: 'Создать',
          saving: 'Сохранение...',
          save: 'Сохранить',
          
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
          cancel: 'Отмена',
          delete: 'Удалить',
          edit: 'Редактировать',
          add: 'Добавить',
          tryAgain: 'Попробовать снова',
          
          // Messages
          noTripPlansYet: 'Пока нет планов поездок',
          createYourFirstPlan: 'Создайте свой первый план путешествия',
          errorLoadingPlans: 'Ошибка при загрузке планов',
          planNameRequired: 'Необходимо указать название плана',
          planCreatedSuccess: 'План успешно создан',
          errorCreatingPlan: 'Ошибка при создании плана',
          planUpdatedSuccess: 'План успешно обновлен',
          errorUpdatingPlan: 'Ошибка при обновлении плана',
          planDeletedSuccess: 'План успешно удален',
          errorDeletingPlan: 'Ошибка при удалении плана',
          
          // Russian texts as they are
          'Нет мест для обработки в текущем плане': 'Нет мест для обработки в текущем плане',
          'Начинаем обработку мест...': 'Начинаем обработку мест...',
          'Обработка {count} мест...': 'Обработка {count} мест...',
          'Ошибка: {message}': 'Ошибка: {message}',
          'Места успешно обновлены! Обновлено: {count} мест': 'Места успешно обновлены! Обновлено: {count} мест',
          'Не удалось обновить данные': 'Не удалось обновить данные',
          'Не удалось получить данные о текущем плане': 'Не удалось получить данные о текущем плане',
          'Добавление нового дня...': 'Добавление нового дня...',
          'День {day} успешно добавлен': 'День {day} успешно добавлен',
          'Ошибка при добавлении дня: {message}': 'Ошибка при добавлении дня: {message}',
          'Произошла ошибка при загрузке данных': 'Произошла ошибка при загрузке данных'
        }
      }
    },
    lng: 'ru', // Устанавливаем русский язык как язык по умолчанию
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
