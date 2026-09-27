import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { RefreshCw, Database, Globe2 } from "lucide-react";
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

interface BulkJobCountry {
  code: string;
  status: 'queued' | 'running' | 'done' | 'error';
  cityCount?: number;
  error?: string;
}

interface BulkJobStatus {
  jobId: string;
  done: boolean;
  total: number;
  completed: number;
  countries: BulkJobCountry[];
}

export const SyncGeodataButton = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [currentAction, setCurrentAction] = useState<string>("");
  const [countryCode, setCountryCode] = useState("");
  const [language, setLanguage] = useState("en");

  // Bulk-sync state
  const [bulkJobId, setBulkJobId] = useState<string | null>(null);
  const [bulkStatus, setBulkStatus] = useState<BulkJobStatus | null>(null);
  const pollRef = useRef<number | null>(null);

  const syncGeodata = async (action: SyncAction) => {
    setIsLoading(true);
    setCurrentAction(action);

    try {
      const { data, error } = await supabase.functions.invoke('sync-geodata', {
        body: {
          action,
          language,
          ...(countryCode && { countryCode: countryCode.toUpperCase() })
        }
      });

      if (error) throw error;

      const result = data as SyncResult;

      if (result.success) {
        if (action === 'sync-all' && result.results) {
          toast.success('Все данные синхронизированы', {
            description: `Континенты: ${result.results.continents.count}, Страны: ${result.results.countries.count}, Регионы: ${result.results.regions.count}, Города: ${result.results.cities.count}`,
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

  // ---- Bulk sync top-50 countries ----
  const startBulkSync = async () => {
    try {
      const { data, error } = await supabase.functions.invoke('bulk-sync-cities', {
        body: { action: 'start', language },
      });
      if (error) throw error;
      const jobId = data?.jobId as string | undefined;
      if (!jobId) {
        toast.info('Все топ-50 стран уже имеют города в базе');
        return;
      }
      toast.success(`Запущена догрузка ${data.queued} стран (${data.skipped} уже заполнены)`);
      setBulkJobId(jobId);
      setBulkStatus({
        jobId,
        done: false,
        total: data.queued,
        completed: 0,
        countries: (data.countries as string[]).map((code) => ({ code, status: 'queued' as const })),
      });
    } catch (e: any) {
      console.error(e);
      toast.error(`Не удалось запустить: ${e.message}`);
    }
  };

  const startEuropeSync = async () => {
    try {
      const { data, error } = await supabase.functions.invoke('bulk-sync-cities', {
        body: { action: 'start', scope: 'europe', language: 'all' },
      });
      if (error) throw error;
      if (!data?.jobId) throw new Error(data?.error || 'Нет доступных стран');
      setBulkJobId(data.jobId);
      setBulkStatus({ jobId: data.jobId, done: false, total: data.queued || data.total || 0, completed: data.completed || 0, countries: (data.countries || []).map((code: string) => ({ code, status: 'queued' as const })) });
      toast.success(data.alreadyRunning ? 'Продолжается текущая загрузка' : `Загрузка запущена: ${data.queued} стран`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Не удалось начать загрузку');
    }
  };

  // Poll bulk job status every 5s.
  useEffect(() => {
    if (!bulkJobId) return;
    const tick = async () => {
      try {
        const { data, error } = await supabase.functions.invoke('bulk-sync-cities', {
          body: { action: 'status', jobId: bulkJobId },
        });
        if (error) throw error;
        if (data?.error) {
          // Worker recycled — stop polling.
          if (pollRef.current) window.clearInterval(pollRef.current);
          return;
        }
        setBulkStatus(data as BulkJobStatus);
        if (data?.done) {
          if (pollRef.current) window.clearInterval(pollRef.current);
          const ok = (data.countries as BulkJobCountry[]).filter((c) => c.status === 'done').length;
          const fail = (data.countries as BulkJobCountry[]).filter((c) => c.status === 'error').length;
          toast.success(`Догрузка завершена: ${ok} успешно, ${fail} с ошибкой`);
        }
      } catch (e) {
        console.warn('poll failed', e);
      }
    };
    tick();
    pollRef.current = window.setInterval(tick, 5000);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [bulkJobId]);

  const getActionLabel = (action: SyncAction) => {
    switch (action) {
      case 'sync-continents': return 'Континенты';
      case 'sync-countries': return 'Страны';
      case 'sync-regions': return 'Регионы';
      case 'sync-cities': return 'Города';
      case 'sync-all': return 'Всё';
      default: return '';
    }
  };

  const SyncButton = ({ action, variant = "outline" }: { action: SyncAction; variant?: "outline" | "default" }) => (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant={variant} disabled={isLoading} className="gap-2">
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
              <span className="block mt-2 font-semibold">Это может занять несколько минут.</span>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Отмена</AlertDialogCancel>
          <AlertDialogAction onClick={() => syncGeodata(action)}>Продолжить</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  const bulkRunning = bulkStatus && !bulkStatus.done;
  const bulkProgress = bulkStatus
    ? Math.round((bulkStatus.completed / Math.max(bulkStatus.total, 1)) * 100)
    : 0;

  return (
    <div className="flex flex-col gap-6">
      {/* --- Manual sync card --- */}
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

      {/* --- Bulk top-50 cities card --- */}
      <div className="flex flex-col gap-4 p-6 border rounded-lg bg-card">
        <h2 className="text-2xl font-bold">Все города Европы</h2>
        <p className="text-sm text-muted-foreground">Загружает все страницы городов европейских стран на английском, русском и испанском. Расходует запросы Oxilor; запускать после проверки лимита.</p>
        <AlertDialog>
          <AlertDialogTrigger asChild><Button variant="outline" disabled={!!bulkRunning} className="self-start gap-2"><Globe2 size={16} />Загрузить Европу</Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Загрузить все города Европы?</AlertDialogTitle><AlertDialogDescription>Каждая страна будет запрошена постранично на трёх языках. Это может занять много времени и израсходовать лимит Oxilor.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Отмена</AlertDialogCancel><AlertDialogAction onClick={startEuropeSync}>Запустить</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      <div className="flex flex-col gap-4 p-6 border rounded-lg bg-card">
        <div className="flex items-start gap-3">
          <Globe2 className="h-6 w-6 text-primary mt-1" />
          <div>
            <h2 className="text-2xl font-bold">Догрузка городов: топ-50 туристических стран</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Догружает города для популярных направлений (FR, IT, US, JP, TH...).
              Уже заполненные страны пропускаются. Запускается в фоне, ~1-2 мин на страну.
            </p>
          </div>
        </div>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button disabled={!!bulkRunning} className="gap-2 self-start">
              {bulkRunning ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Globe2 className="h-4 w-4" />
              )}
              {bulkRunning ? 'Идёт догрузка...' : 'Догрузить топ-50'}
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Запустить массовую догрузку?</AlertDialogTitle>
              <AlertDialogDescription>
                Будет запущен фоновый job для ~50 стран. Города для уже заполненных
                стран не перекачиваются. Полное время — до 50 минут.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Отмена</AlertDialogCancel>
              <AlertDialogAction onClick={startBulkSync}>Запустить</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {bulkStatus && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">
                {bulkStatus.completed} / {bulkStatus.total} стран
              </span>
              <span className="text-muted-foreground">{bulkProgress}%</span>
            </div>
            <Progress value={bulkProgress} />
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 max-h-48 overflow-y-auto">
              {bulkStatus.countries.map((c) => (
                <div
                  key={c.code}
                  title={c.error || (c.cityCount != null ? `${c.cityCount} городов` : c.status)}
                  className={`text-center text-xs font-mono px-1.5 py-1 rounded border ${
                    c.status === 'done'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                      : c.status === 'running'
                      ? 'bg-primary/10 border-primary/40 text-primary animate-pulse'
                      : c.status === 'error'
                      ? 'bg-destructive/10 border-destructive/30 text-destructive'
                      : 'bg-muted border-border text-muted-foreground'
                  }`}
                >
                  {c.code}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
