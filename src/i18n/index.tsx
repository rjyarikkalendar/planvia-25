
import { createContext, useContext } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from './i18n'; // Import the i18n instance

// Create context for localization with correct typing
const LanguageContext = createContext({
  language: i18n.language,
  t: i18n.t,
  i18n: i18n,
  // Update type definition to match the actual return type of i18n.changeLanguage
  changeLanguage: (lang: string) => Promise.resolve(i18n.t),
});

// Hook for using localization context
export const useLanguage = () => {
  const context = useContext(LanguageContext);
  
  return {
    language: context.language,
    t: context.t,
    i18n: context.i18n,
    changeLanguage: context.changeLanguage,
  };
};

// Provider for localization context
export const LanguageProvider = ({ children }: { children: React.ReactNode }) => {
  const { i18n } = useTranslation();

  const changeLanguage = (lang: string) => {
    return i18n.changeLanguage(lang);
  };

  const value = {
    language: i18n.language,
    t: i18n.t,
    i18n: i18n,
    changeLanguage,
  };

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
};

// Translation dictionary for accessing directly
export const locales = {
  // Общие фразы
  exploreWorld: {
    en: "Explore the World",
    es: "Explora el Mundo",
    ru: "Исследуйте Мир"
  },
  planTravel: {
    en: "Plan your perfect travel with AI",
    es: "Planifica tu viaje perfecto con IA",
    ru: "Спланируйте свое идеальное путешествие с помощью ИИ"
  },
  chooseDestination: {
    en: "Choose a Destination",
    es: "Elige un Destino",
    ru: "Выберите Направление"
  },
  createPlanWithAI: {
    en: "Create Plan with AI",
    es: "Crear Plan con IA",
    ru: "Создать План с ИИ"
  },
  popularDestinations: {
    en: "Popular Destinations",
    es: "Destinos Populares",
    ru: "Популярные Направления"
  },
  routeDetails: {
    en: "Route Details",
    es: "Detalles de la Ruta",
    ru: "Детали Маршрута"
  },
  hideDetails: {
    en: "Hide Details",
    es: "Ocultar Detalles",
    ru: "Скрыть Детали"
  },
  day: {
    en: "Day",
    es: "Día",
    ru: "День"
  },
  km: {
    en: "km",
    es: "km",
    ru: "км"
  },
  meters: {
    en: "m",
    es: "m",
    ru: "м"
  },
  hours: {
    en: "hours",
    es: "horas",
    ru: "часов"
  },
  minutes: {
    en: "min",
    es: "min",
    ru: "мин"
  },
  seconds: {
    en: "sec",
    es: "seg",
    ru: "сек"
  },
  runProcess: {
    en: "Run Process",
    es: "Ejecutar Proceso",
    ru: "Запустить Процесс"
  },
  updatePlaces: {
    en: "Update Places",
    es: "Actualizar Lugares",
    ru: "Обновить Места"
  },
  addDay: {
    en: "Add Day",
    es: "Agregar Día",
    ru: "Добавить День"
  },
  aiPoweredPlanner: {
    en: "AI-Powered Trip Planner",
    es: "Planificador de Viajes con IA",
    ru: "Планировщик Поездок на основе ИИ"
  },
  enterDestination: {
    en: "Enter your destination...",
    es: "Ingrese su destino...",
    ru: "Введите пункт назначения..."
  },
  generatePlan: {
    en: "Generate Plan",
    es: "Generar Plan",
    ru: "Создать План"
  },
  generatingPlan: {
    en: "Generating Plan...",
    es: "Generando Plan...",
    ru: "Создание Плана..."
  },
  destinationRequired: {
    en: "Destination is required",
    es: "Se requiere un destino",
    ru: "Требуется указать пункт назначения"
  },
  errorGeneratingPlan: {
    en: "Error generating trip plan",
    es: "Error al generar el plan de viaje",
    ru: "Ошибка при создании плана поездки"
  },
  goBack: {
    en: "Go Back",
    es: "Regresar",
    ru: "Вернуться"
  },
  next: {
    en: "Next",
    es: "Siguiente",
    ru: "Далее"
  },
  previous: {
    en: "Previous",
    es: "Предыдущий",
    ru: "Предыдущий"
  },
  step: {
    en: "Step",
    es: "Paso",
    ru: "Шаг"
  },
  enterDetails: {
    en: "Enter Details",
    es: "Ingrese Detalles",
    ru: "Введите Детали"
  },
  refinePreferences: {
    en: "Refine Preferences",
    es: "Ajustar Preferencias",
    ru: "Уточните Настройки"
  },
  reviewItinerary: {
    en: "Review Itinerary",
    es: "Revisar Itinerario",
    ru: "Проверьте Маршрут"
  },
  customizeItinerary: {
    en: "Customize Itinerary",
    es: "Personalizar Itinerario",
    ru: "Настроить Маршрут"
  },
  accommodation: {
    en: "Accommodation",
    es: "Alojamiento",
    ru: "Размещение"
  },
  transportation: {
    en: "Transportation",
    es: "Transporte",
    ru: "Транспорт"
  },
  activities: {
    en: "Activities",
    es: "Actividades",
    ru: "Мероприятия"
  },
  budget: {
    en: "Budget",
    es: "Presupuesto",
    ru: "Бюджет"
  },
  duration: {
    en: "Duration",
    es: "Duración",
    ru: "Продолжительность"
  },
  travelStyle: {
    en: "Travel Style",
    es: "Estilo de Viaje",
    ru: "Стиль Путешествия"
  },
  notes: {
    en: "Notes",
    es: "Notas",
    ru: "Заметки"
  },
  optional: {
    en: "Optional",
    es: "Opcional",
    ru: "Необязательно"
  },
  enterBudget: {
    en: "Enter your budget",
    es: "Ingrese su presupuesto",
    ru: "Введите свой бюджет"
  },
  enterDuration: {
    en: "Enter trip duration",
    es: "Ingrese la duración del viaje",
    ru: "Введите продолжительность поездки"
  },
  selectTravelStyle: {
    en: "Select your travel style",
    es: "Seleccione su estilo de viaje",
    ru: "Выберите свой стиль путешествия"
  },
  addNotes: {
    en: "Add any specific notes",
    es: "Agregue notas específicas",
    ru: "Добавьте любые конкретные заметки"
  },
  budgetPlaceholder: {
    en: "e.g., $1000",
    es: "p. ej., $1000",
    ru: "например, 1000 $"
  },
  durationPlaceholder: {
    en: "e.g., 7 days",
    es: "p. ej., 7 días",
    ru: "например, 7 дней"
  },
  notesPlaceholder: {
    en: "e.g., prefer historical sites",
    es: "p. ej., prefiero sitios históricos",
    ru: "например, предпочитаю исторические места"
  },
  selectAccommodation: {
    en: "Select Accommodation",
    es: "Seleccionar Alojamiento",
    ru: "Выберите Размещение"
  },
  selectTransportation: {
    en: "Select Transportation",
    es: "Seleccionar Transporte",
    ru: "Выберите Транспорт"
  },
  selectActivities: {
    en: "Select Activities",
    es: "Seleccionar Actividades",
    ru: "Выберите Мероприятия"
  },
  hotel: {
    en: "Hotel",
    es: "Hotel",
    ru: "Отель"
  },
  hostel: {
    en: "Hostel",
    es: "Hostal",
    ru: "Хостел"
  },
  apartment: {
    en: "Apartment",
    es: "Apartamento",
    ru: "Квартира"
  },
  flight: {
    en: "Flight",
    es: "Vuelo",
    ru: "Полет"
  },
  train: {
    en: "Train",
    es: "Tren",
    ru: "Поезд"
  },
  car: {
    en: "Car",
    es: "Coche",
    ru: "Машина"
  },
  museums: {
    en: "Museums",
    es: "Museos",
    ru: "Музеи"
  },
  outdoorActivities: {
    en: "Outdoor Activities",
    es: "Actividades al Aire Libre",
    ru: "Мероприятия на открытом воздухе"
  },
  localTours: {
    en: "Local Tours",
    es: "Tours Locales",
    ru: "Местные Туры"
  },
  submit: {
    en: "Submit",
    es: "Enviar",
    ru: "Отправить"
  },
  submitting: {
    en: "Submitting...",
    es: "Enviando...",
    ru: "Отправка..."
  },
  itinerary: {
    en: "Itinerary",
    es: "Itinerario",
    ru: "Маршрут"
  },
  aiGeneratedItinerary: {
    en: "AI-Generated Itinerary",
    es: "Itinerario Generado por IA",
    ru: "Маршрут, Сгенерированный ИИ"
  },
  edit: {
    en: "Edit",
    es: "Редактировать",
    ru: "Редактировать"
  },
  delete: {
    en: "Delete",
    es: "Удалить",
    ru: "Удалить"
  },
  confirmDelete: {
    en: "Confirm Delete",
    es: "Подтвердить Удаление",
    ru: "Подтвердить Удаление"
  },
  areYouSureDelete: {
    en: "Are you sure you want to delete this?",
    es: "¿Estás seguro de que quieres eliminar esto?",
    ru: "Вы уверены, что хотите это удалить?"
  },
  cancel: {
    en: "Cancel",
    es: "Отмена",
    ru: "Отмена"
  },
  deleting: {
    en: "Deleting...",
    es: "Удаление...",
    ru: "Удаление..."
  },
  placeDetails: {
    en: "Place Details",
    es: "Детали Места",
    ru: "Детали Места"
  },
  address: {
    en: "Address",
    es: "Адрес",
    ru: "Адрес"
  },
  rating: {
    en: "Rating",
    es: "Рейтинг",
    ru: "Рейтинг"
  },
  phone: {
    en: "Phone",
    es: "Телефон",
    ru: "Телефон"
  },
  website: {
    en: "Website",
    es: "Веб-сайт",
    ru: "Веб-сайт"
  },
  description: {
    en: "Description",
    es: "Описание",
    ru: "Описание"
  },
  types: {
    en: "Types",
    es: "Типы",
    ru: "Типы"
  },
  noDescription: {
    en: "No Description",
    es: "Нет Описания",
    ru: "Нет Описания"
  },
  noWebsite: {
    en: "No Website",
    es: "Нет Веб-сайта",
    ru: "Нет Веб-сайта"
  },
  noPhone: {
    en: "No Phone",
    es: "Нет Телефона",
    ru: "Нет Телефона"
  },
  noAddress: {
    en: "No Address",
    es: "Нет Адреса",
    ru: "Нет Адреса"
  },
  noRating: {
    en: "No Rating",
    es: "Нет Рейтинга",
    ru: "Нет Рейтинга"
  },
  
  // Trip Plans
  myTripPlans: {
    en: 'My Trip Plans',
    es: 'Mis Planes de Viaje',
    ru: 'Мои Планы Поездок'
  },
  createTripPlan: {
    en: 'Create Trip Plan',
    es: 'Crear Plan de Viaje',
    ru: 'Создать План Поездки'
  },
  createNewPlan: {
    en: 'Create New Plan',
    es: 'Crear Nuevo Plan',
    ru: 'Создать Новый План'
  },
  enterPlanDetails: {
    en: 'Enter the details for your new trip plan.',
    es: 'Ingresa los detalles para tu nuevo plan de viaje.',
    ru: 'Введите детали для вашего нового плана поездки.'
  },
  planName: {
    en: 'Plan Name',
    es: 'Nombre del Plan',
    ru: 'Название Плана'
  },
  planDescription: {
    en: 'Plan Description (Optional)',
    es: 'Descripción del Plan (Opcional)',
    ru: 'Описание Плана (Опционально)'
  },
  enterPlanName: {
    en: 'Enter plan name',
    es: 'Ingresa el nombre del plan',
    ru: 'Введите название плана'
  },
  enterPlanDescription: {
    en: 'Enter plan description',
    es: 'Ingresa la descripción del plan',
    ru: 'Введите описание плана'
  },
  create: {
    en: 'Create',
    es: 'Crear',
    ru: 'Создать'
  },
  creating: {
    en: 'Creating...',
    es: 'Creando...',
    ru: 'Создание...'
  },
  save: {
    en: 'Save',
    es: 'Guardar',
    ru: 'Сохранить'
  },
  saving: {
    en: 'Saving...',
    es: 'Guardando...',
    ru: 'Сохранение...'
  },
  editPlan: {
    en: 'Edit Plan',
    es: 'Editar Plan',
    ru: 'Редактировать План'
  },
  noTripPlansYet: {
    en: 'You don\'t have any trip plans yet.',
    es: 'Aún no tienes planes de viaje.',
    ru: 'У вас пока нет планов поездок.'
  },
  createYourFirstPlan: {
    en: 'Create your first plan to get started!',
    es: '¡Crea tu primer plan para comenzar!',
    ru: 'Создайте свой первый план, чтобы начать!'
  },
  tryAgain: {
    en: 'Try Again',
    es: 'Intentar de Nuevo',
    ru: 'Попробовать Снова'
  },
  planNameRequired: {
    en: 'Plan name is required',
    es: 'El nombre del plan es obligatorio',
    ru: 'Название плана обязательно'
  },
  planCreatedSuccess: {
    en: 'Trip plan created successfully!',
    es: '¡Plan de viaje creado con éxito!',
    ru: 'План поездки успешно создан!'
  },
  planUpdatedSuccess: {
    en: 'Trip plan updated successfully!',
    es: '¡Plan de viaje actualizado con éxito!',
    ru: 'План поездки успешно обновлен!'
  },
  planDeletedSuccess: {
    en: 'Trip plan deleted successfully!',
    es: '¡Plan de viaje eliminado con éxito!',
    ru: 'План поездки успешно удален!'
  },
  errorLoadingPlans: {
    en: 'Error loading trip plans',
    es: 'Error al cargar los planes de viaje',
    ru: 'Ошибка при загрузке планов поездок'
  },
  errorCreatingPlan: {
    en: 'Error creating trip plan',
    es: 'Error al crear el plan de viaje',
    ru: 'Ошибка при создании плана поездки'
  },
  errorUpdatingPlan: {
    en: 'Error updating trip plan',
    es: 'Error al actualizar el plan de viaje',
    ru: 'Ошибка при обновлении плана поездки'
  },
  errorDeletingPlan: {
    en: 'Error deleting trip plan',
    es: 'Error al eliminar el plan de viaje',
    ru: 'Ошибка при удалении плана поездки'
  },
  plan: {
    en: 'Plan',
    es: 'Plan',
    ru: 'План'
  },
  route: {
    en: 'Route',
    es: 'Ruta',
    ru: 'Маршрут'
  },
  settings: {
    en: 'Settings',
    es: 'Configuración',
    ru: 'Настройки'
  },
  tripName: {
    en: 'Trip Name',
    es: 'Nombre del Viaje',
    ru: 'Название Поездки'
  },
  enterTripName: {
    en: 'Enter trip name',
    es: 'Ingrese nombre del viaje',
    ru: 'Введите название поездки'
  },
  tripDate: {
    en: 'Trip Date',
    es: 'Fecha del Viaje',
    ru: 'Дата Поездки'
  }
};

// Добавляем переводы в i18n
i18n.addResourceBundle('en', 'translation', {}, true, true);
i18n.addResourceBundle('es', 'translation', {}, true, true);
i18n.addResourceBundle('ru', 'translation', {}, true, true);

// Теперь добавляем все локализации в соответствующие языковые ресурсы
Object.entries(locales).forEach(([key, translations]) => {
  Object.entries(translations).forEach(([lang, value]) => {
    i18n.addResource(lang, 'translation', key, value);
  });
});

export default i18n;
