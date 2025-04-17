
import { useLanguage } from "@/i18n";
import { MultilanguageData } from "@/hooks/useTripPlan";

export const useLocalizedContent = <T extends { multilingual?: MultilanguageData }>(
  item: T | undefined
): T | undefined => {
  const { i18n } = useLanguage();
  
  if (!item || !item.multilingual) return item;
  
  const currentLang = i18n.language;
  const fallbackLang = 'en';
  
  // Create a copy of the item
  const localizedItem = { ...item } as T;
  
  // Get translation for current language or fallback
  const translation = 
    item.multilingual[currentLang] || 
    item.multilingual[fallbackLang] || 
    Object.values(item.multilingual)[0];
  
  if (translation) {
    // Apply translations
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
};
