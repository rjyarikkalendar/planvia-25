import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { RefreshCw, Database } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

type SyncAction = 
  | 'sync-continents' 
  | 'sync-countries' 
  | 'sync-regions' 
  | 'sync-cities' 
  | 'sync-all';

interface SyncResult {
  success: boolean;
  count?: number;
  results?: {
    continents: { success: boolean; count: number };
    countries: { success: boolean; count: number };
    regions: { success: boolean; count: number };
    cities: { success: boolean; count: number };
  };
}

export const SyncGeodataButton = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [currentAction, setCurrentAction] = useState<string>("");
  const [countryCode, setCountryCode] = useState("");
  const [language, setLanguage] = useState("en");

  const syncGeodata = async (action: SyncAction) => {
    setIsLoading(true);
    setCurrentAction(action);
    
    try {
      const actionText = countryCode 
        ? `${action} для страны ${countryCode}` 
        : action;
      console.log(`Starting sync: ${actionText}`);
      
      const { data, error } = await supabase.functions.invoke('sync-geodata', {
        body: { 
          action,
          language,
          ...(countryCode && { countryCode: countryCode.toUpperCase() })
        }
      });

      if (error) {
        throw error;
      }

      const result = data as SyncResult;
      
      if (result.success) {
        if (action === 'sync-all' && result.results) {
          toast.success('Все данные успешно синхронизированы', {
            description: `
              Континенты: ${result.results.continents.count}
              Страны: ${result.results.countries.count}
              Регионы: ${result.results.regions.count}
              Города: ${result.results.cities.count}
            `
          });
        } else {
          toast.success(`Синхронизация завершена: ${result.count} записей`);
        }
      } else {
        toast.error('Ошибка при синхронизации');
      }
    } catch (error) {
      console.error('Sync error:', error);
      toast.error('Произошла ошибка при синхронизации');
    } finally {
      setIsLoading(false);
      setCurrentAction("");
    }
  };

  const getActionLabel = (action: SyncAction) => {
    switch (action) {
      case 'sync-continents':
        return 'Континенты';
      case 'sync-countries':
        return 'Страны';
      case 'sync-regions':
        return 'Регионы';
      case 'sync-cities':
        return 'Города';
      case 'sync-all':
        return 'Всё';
      default:
        return '';
    }
  };

  const SyncButton = ({ action, variant = "outline" }: { action: SyncAction; variant?: "outline" | "default" }) => (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant={variant}
          disabled={isLoading}
          className="gap-2"
        >
          {isLoading && currentAction === action ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <Database className="h-4 w-4" />
          )}
          {getActionLabel(action)}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Подтверждение синхронизации</AlertDialogTitle>
          <AlertDialogDescription>
            Вы уверены, что хотите выполнить: {getActionLabel(action)}?
            {action === 'sync-all' && (
              <span className="block mt-2 font-semibold">
                Это может занять несколько минут.
              </span>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Отмена</AlertDialogCancel>
          <AlertDialogAction onClick={() => syncGeodata(action)}>
            Продолжить
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return (
    <div className="flex flex-col gap-4 p-6 border rounded-lg bg-card">
      <h2 className="text-2xl font-bold">Синхронизация</h2>
      <p className="text-sm text-muted-foreground">
        Заполните справочники континентов, стран, регионов и городов из API Oxilor
      </p>
      
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="language">Язык</Label>
            <Select value={language} onValueChange={setLanguage} disabled={isLoading}>
              <SelectTrigger id="language">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="es">Español</SelectItem>
                <SelectItem value="ru">Русский</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="countryCode">Код страны</Label>
            <Input
              id="countryCode"
              placeholder="RU, US, CN..."
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
              maxLength={2}
              disabled={isLoading}
            />
          </div>
        </div>
        
        <p className="text-xs text-muted-foreground">
          Код страны для регионов и городов. Пустое поле = все страны (долго!)
        </p>
        
        <div className="grid grid-cols-2 gap-3">
          <SyncButton action="sync-continents" />
          <SyncButton action="sync-countries" />
          <SyncButton action="sync-regions" />
          <SyncButton action="sync-cities" />
        </div>
        
        <div className="pt-2">
          <SyncButton action="sync-all" variant="default" />
        </div>
      </div>
    </div>
  );
};
