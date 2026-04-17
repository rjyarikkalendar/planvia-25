import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Flame, RefreshCw } from "lucide-react";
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

// Mirrors the JobStatus shape returned by warm-cache-plans edge function.
interface WarmCity {
  countryCode: string;
  city: string;
  status: "queued" | "running" | "done" | "error";
  planId?: string;
  error?: string;
}
interface WarmJobStatus {
  jobId: string;
  done: boolean;
  total: number;
  completed: number;
  cities: WarmCity[];
}

/**
 * Admin button + progress for warming the place cache.
 * Triggers warm-cache-plans which generates a 5-day plan for the top-1 city
 * of each top-50 tourist country. Polls status every 5s.
 */
export const WarmCachePlansButton = () => {
  const [jobId, setJobId] = useState<string | null>(null);
  const [status, setStatus] = useState<WarmJobStatus | null>(null);
  const [starting, setStarting] = useState(false);
  const pollRef = useRef<number | null>(null);

  const start = async (mode: "top-tourist" | "top-tourist-1") => {
    setStarting(true);
    try {
      const { data, error } = await supabase.functions.invoke("warm-cache-plans", {
        body: { action: "start", mode },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const id = data?.jobId as string | undefined;
      if (!id) throw new Error("No jobId returned");
      if (data?.alreadyRunning) {
        toast.info(`Прогрев уже идёт: ${data.completed}/${data.total}`);
      } else {
        toast.success(`Запущен прогрев ${data.queued} городов`);
      }
      setJobId(id);
      setStatus({
        jobId: id,
        done: false,
        total: data.queued ?? data.total ?? 0,
        completed: data.completed ?? 0,
        cities: (data.cities as string[] | undefined)?.map((s) => {
          const [countryCode, ...rest] = s.split("/");
          return { countryCode, city: rest.join("/"), status: "queued" as const };
        }) ?? [],
      });
    } catch (e: any) {
      console.error(e);
      toast.error(`Не удалось запустить: ${e.message}`);
    } finally {
      setStarting(false);
    }
  };

  // Poll status every 5s while job is active.
  useEffect(() => {
    if (!jobId) return;
    const tick = async () => {
      try {
        const { data, error } = await supabase.functions.invoke("warm-cache-plans", {
          body: { action: "status", jobId },
        });
        if (error) throw error;
        if (data?.error) {
          if (pollRef.current) window.clearInterval(pollRef.current);
          return;
        }
        setStatus(data as WarmJobStatus);
        if (data?.done) {
          if (pollRef.current) window.clearInterval(pollRef.current);
          const ok = (data.cities as WarmCity[]).filter((c) => c.status === "done").length;
          const fail = (data.cities as WarmCity[]).filter((c) => c.status === "error").length;
          toast.success(`Прогрев завершён: ${ok} ок, ${fail} с ошибкой`);
        }
      } catch (e) {
        console.warn("warm-cache poll failed", e);
      }
    };
    tick();
    pollRef.current = window.setInterval(tick, 5000);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [jobId]);

  const running = status && !status.done;
  const progress = status ? Math.round((status.completed / Math.max(status.total, 1)) * 100) : 0;

  return (
    <div className="flex flex-col gap-3 p-4 border rounded-lg bg-card">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-start gap-3">
          <Flame className="h-5 w-5 text-primary mt-0.5" />
          <div>
            <h3 className="font-semibold">Прогрев кеша туристических городов</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Генерирует 5-дневные планы для топ-городов туристических стран.
              ~30-60с на город. Заполняет таблицу places для будущих кеш-хитов.
            </p>
          </div>
        </div>

        <div className="flex gap-2 shrink-0 flex-wrap">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button disabled={!!running || starting} size="sm" variant="outline" className="gap-2">
                {(running || starting) ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Flame className="h-4 w-4" />
                )}
                Топ-1 турист × 50 стран
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Прогреть топ-1 туристический город?</AlertDialogTitle>
                <AlertDialogDescription>
                  Будет запущено ~50 планов (по 1 главному туристическому городу на каждую из
                  50 стран: Paris, Tokyo, Bangkok и т.д.). Список основан на UNWTO/Mastercard
                  Global Destinations Index. Время — до 50 минут.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Отмена</AlertDialogCancel>
                <AlertDialogAction onClick={() => start("top-tourist-1")}>
                  Запустить топ-1
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button disabled={!!running || starting} size="sm" className="gap-2">
                {(running || starting) ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Flame className="h-4 w-4" />
                )}
                {running ? "Идёт прогрев..." : "Топ-2 туристов × 50 стран"}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Прогреть топ-2 туристических городов?</AlertDialogTitle>
                <AlertDialogDescription>
                  Будет запущено ~100 планов (по 2 туристических города на каждую из 50 стран:
                  Paris/Nice, Tokyo/Kyoto, Bangkok/Phuket и т.д.). Список кураторский — основан на
                  UNWTO/Mastercard Global Destinations Index. Полное время — до 100 минут.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Отмена</AlertDialogCancel>
                <AlertDialogAction onClick={() => start("top-tourist")}>
                  Запустить топ-2
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      {status && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">{status.completed} / {status.total} городов</span>
            <span className="text-muted-foreground">{progress}%</span>
          </div>
          <Progress value={progress} />
          {status.cities.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 max-h-40 overflow-y-auto pt-1">
              {status.cities.map((c, i) => (
                <div
                  key={`${c.countryCode}-${c.city}-${i}`}
                  title={c.error || (c.planId ? `plan: ${c.planId}` : c.status)}
                  className={`text-[10px] font-mono px-1.5 py-1 rounded border truncate ${
                    c.status === "done"
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
                      : c.status === "running"
                      ? "bg-primary/10 border-primary/40 text-primary animate-pulse"
                      : c.status === "error"
                      ? "bg-destructive/10 border-destructive/30 text-destructive"
                      : "bg-muted border-border text-muted-foreground"
                  }`}
                >
                  {c.countryCode} · {c.city}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
