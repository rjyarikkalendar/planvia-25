
import { create } from 'zustand';

export type Language = 'en' | 'es' | 'ru';

// Translation dictionary type
export type Translations = {
  [key: string]: {
    [lng in Language]: string;
  };
};

// Translation keys for the application
export const translations: Translations = {
  // Common
  appName: {
    en: 'PlanVia',
    es: 'PlanVia',
    ru: 'PlanVia'
  },
  
  // Home page
  exploreWorld: {
    en: 'Explore the world with PlanVia',
    es: 'Explora el mundo con PlanVia',
    ru: 'Исследуйте мир с PlanVia'
  },
  planTravel: {
    en: 'Plan your travels easily and conveniently',
    es: 'Planifica tus viajes fácil y cómodamente',
    ru: 'Планируйте свои путешествия легко и удобно'
  },
  chooseDestination: {
    en: 'Choose Destination',
    es: 'Elegir Destino',
    ru: 'Выбрать направление'
  },
  createPlanWithAI: {
    en: 'Create Plan with AI',
    es: 'Crear Plan con IA',
    ru: 'Составить план с ИИ'
  },
  popularDestinations: {
    en: 'Popular Destinations',
    es: 'Destinos Populares',
    ru: 'Популярные направления'
  },
  
  // Tabs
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

  // Route page
  details: {
    en: 'Details',
    es: 'Detalles',
    ru: 'Детали'
  },
  routeDetails: {
    en: 'Route Details',
    es: 'Detalles de la ruta',
    ru: 'Детали маршрута'
  },
  hideDetails: {
    en: 'Hide Details',
    es: 'Ocultar Detalles',
    ru: 'Скрыть детали'
  },
  expandDetails: {
    en: 'Expand Details',
    es: 'Ampliar Detalles',
    ru: 'Развернуть детали'
  },
  collapseDetails: {
    en: 'Collapse Details',
    es: 'Colapsar Detalles',
    ru: 'Свернуть детали'
  },
  day: {
    en: 'day',
    es: 'día',
    ru: 'день'
  },
  
  // AI planner page
  aiPlanner: {
    en: 'AI Travel Planner',
    es: 'Planificador de Viajes con IA',
    ru: 'Планировщик Путешествий с ИИ'
  },
  startConversation: {
    en: 'What kind of travel are you planning?',
    es: '¿Qué tipo de viaje estás planeando?',
    ru: 'Какое путешествие вы планируете?'
  },
  destinations: {
    en: 'Destinations',
    es: 'Destinos',
    ru: 'Направления'
  },
  activities: {
    en: 'Activities',
    es: 'Actividades',
    ru: 'Активности'
  },
  duration: {
    en: 'Duration',
    es: 'Duración',
    ru: 'Продолжительность'
  },
  budget: {
    en: 'Budget',
    es: 'Presupuesto',
    ru: 'Бюджет'
  },
  
  // Settings Dialog
  settings: {
    en: 'Settings',
    es: 'Configuración',
    ru: 'Настройки'
  },
  tripName: {
    en: 'Trip Name',
    es: 'Nombre del Viaje',
    ru: 'Название поездки'
  },
  tripDate: {
    en: 'Trip Date',
    es: 'Fecha del Viaje',
    ru: 'Дата поездки'
  },
  enterTripName: {
    en: 'Enter trip name',
    es: 'Ingrese el nombre del viaje',
    ru: 'Введите название поездки'
  }
};

// Create language store with Zustand
interface LanguageState {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: string) => string;
}

export const useLanguage = create<LanguageState>((set, get) => ({
  language: 'ru', // Default language
  setLanguage: (language) => set({ language }),
  t: (key) => {
    const { language } = get();
    return translations[key]?.[language] || key;
  }
}));
