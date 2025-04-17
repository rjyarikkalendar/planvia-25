
import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from './i18n';
import { Language } from '@/components/LanguageSelector';
import { MultilanguageData } from '@/hooks/useTripPlan';

interface LanguageContextType {
  language: string;
  t: (key: string, options?: any) => string;
  i18n: typeof i18n;
  changeLanguage: (lang: string) => Promise<void>;
  localizeContent: <T extends { multilingual?: MultilanguageData }>(item: T | undefined) => T | undefined;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

interface LanguageProviderProps {
  children: ReactNode;
}

export const LanguageProvider: React.FC<LanguageProviderProps> = ({ children }) => {
  const { t, i18n } = useTranslation();
  const [language, setLanguage] = useState<string>(i18n.language || 'ru');

  const changeLanguage = useCallback(async (lang: Language) => {
    try {
      await i18n.changeLanguage(lang);
      setLanguage(lang);
    } catch (error) {
      console.error('Failed to change language:', error);
    }
  }, [i18n]);

  // Функция для локализации данных с учетом многоязычности
  const localizeContent = useCallback(<T extends { multilingual?: MultilanguageData }>(item: T | undefined): T | undefined => {
    if (!item || !item.multilingual) return item;
    
    const currentLang = i18n.language as Language;
    const fallbackLang = 'en'; // Use a hardcoded fallback language instead of accessing i18n.options
    
    // Создаем копию элемента
    const localizedItem = { ...item } as T;
    
    // Получаем перевод для текущего языка или фоллбэка
    const translation = 
      item.multilingual[currentLang] || 
      item.multilingual[fallbackLang] || 
      Object.values(item.multilingual)[0]; // Берем первый доступный перевод
    
    if (translation) {
      // Применяем перевод к элементу
      if ('name' in localizedItem && translation.name) {
        (localizedItem as any).name = translation.name;
      }
      
      if ('address' in localizedItem && translation.address) {
        (localizedItem as any).address = translation.address;
      }
      
      if ('description' in localizedItem && translation.description) {
        (localizedItem as any).description = translation.description;
      }
    }
    
    return localizedItem;
  }, [i18n.language]); // Remove the dependency on i18n.options.fallbackLng

  const value = {
    language,
    t,
    i18n,
    changeLanguage,
    localizeContent
  };

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
};
