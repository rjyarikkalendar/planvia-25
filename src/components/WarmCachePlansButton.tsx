import { useEffect, useRef, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Flame, RefreshCw, Clock, CheckCircle2, AlertCircle } from "lucide-react";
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

// Mirrors public.warm_cache_jobs row (only the fields we use).
interface CompletedEntry {
  countryCode: string;
  city: string;
  status: "done" | "error";
  planId?: string;
  error?: string;
  finishedAt?: string;
}
interface WarmJob {
  id: string;
  mode: string;
  days_per_plan: number;
  total_plans: number;
  cities: Array<{ countryCode: string; city: string; country?: string }>;
  completed: CompletedEntry[];
  completed_count: number;
  failed_count: number;
  status: "queued" | "running" | "done" | "failed";
  current_city: string | null;
  submitted_at: string;
  started_at: string | null;
  finished_at: string | null;
  last_heartbeat: string;
  error: string | null;
}

const POLL_MS = 30_000; // 30s as requested

const fmtAgo = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
};

/**
 * Admin button + progress for warming the place cache. State is persisted in
 * public.warm_cache_jobs and polled every 30s through the warm-cache-status
 * edge function — survives worker recycling.
 */
export const WarmCachePlansButton = () => {
  const [activeJobs, setActiveJobs] = useState<WarmJob[]>([]);
  const [recentJobs, setRecentJobs] = useState<WarmJob[]>([]);
  const [starting, setStarting] = useState(false);
  const [loading, setLoading] = useState(true);
  const pollRef = useRef<number | null>(null);

  const fetchStatus = useCallback(async () => {
    try {
      const { data, error } = await supabase.functions.invoke("warm-cache-status", {
        body: { action: "list", limit: 5 },
      });
      if (error) throw error;
      setActiveJobs((data?.active as WarmJob[]) || []);
      setRecentJobs((data?.recent as WarmJob[]) || []);
    } catch (e) {
      console.warn("[warm-cache] status poll failed", e);
    } finally {
      setLoading(false);
    }
  }, []);

  // Always poll on mount — picks up any in-flight jobs even after page refresh.
  useEffect(() => {
    fetchStatus();
    pollRef.current = window.setInterval(fetchStatus, POLL_MS);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [fetchStatus]);

  const start = async (mode: "top-tourist" | "top-tourist-1") => {
    setStarting(true);
    try {
      const { data, error } = await supabase.functions.invoke("warm-cache-plans", {
        body: { action: "start", mode },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (data?.alreadyRunning) {
        toast.info(`Прогрев уже идёт: ${data.completed}/${data.total}`);
      } else {
        toast.success(`Запущен прогрев ${data.queued} городов. Опрос каждые ${POLL_MS / 1000}с.`);
      }
      // Bump status immediately so UI updates without waiting 30s.
      fetchStatus();
    } catch (e: any) {
      console.error(e);
      toast.error(`Не удалось запустить: ${e.message}`);
    } finally {
      setStarting(false);
    }
  };

  const stopJob = async (jobId: string) => {
    try {
      const { data, error } = await supabase.functions.invoke("warm-cache-plans", {
        body: { action: "stop", jobId },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      toast.success("Прогрев остановлен");
      fetchStatus();
    } catch (e: any) {
      toast.error(`Не удалось остановить: ${e.message}`);
    }
  };

  const anyRunning = activeJobs.length > 0;

  return (
    <div className="flex flex-col gap-3 p-4 border rounded-lg bg-card">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-start gap-3">
          <Flame className="h-5 w-5 text-primary mt-0.5" />
          <div>
            <h3 className="font-semibold">Прогрев кеша туристических городов</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Генерирует {7}-дневные планы для топ-городов. Прогресс хранится в БД,
              опрос каждые {POLL_MS / 1000} сек — переживает обновление страницы и перезапуск воркера.
            </p>
          </div>
        </div>

        <div className="flex gap-2 shrink-0 flex-wrap">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button disabled={anyRunning || starting} size="sm" variant="outline" className="gap-2">
                {(anyRunning || starting) ? (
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
                  50 стран). Время — до 50 минут.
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
              <Button disabled={anyRunning || starting} size="sm" className="gap-2">
                {(anyRunning || starting) ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Flame className="h-4 w-4" />
                )}
                {anyRunning ? "Идёт прогрев..." : "Топ-2 туристов × 50 стран"}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Прогреть топ-2 туристических городов?</AlertDialogTitle>
                <AlertDialogDescription>
                  Будет запущено ~100 планов. Полное время — до 100 минут.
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

          <Button
            size="sm"
            variant="ghost"
            onClick={fetchStatus}
            disabled={loading}
            className="gap-1.5"
            title="Обновить статус сейчас"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span className="text-xs">Обновить</span>
          </Button>
        </div>
      </div>

      {/* Active jobs */}
      {activeJobs.length > 0 && (
        <div className="space-y-3 pt-1">
          <h4 className="text-sm font-semibold flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
            Активные ({activeJobs.length})
          </h4>
          {activeJobs.map((job) => {
            const total = job.total_plans;
            const done = job.completed_count + job.failed_count;
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            return (
              <div key={job.id} className="border rounded-md p-3 bg-background space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="font-medium">{done} / {total}</span>
                    <span className="text-muted-foreground truncate">
                      {job.current_city ? `→ ${job.current_city}` : job.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-muted-foreground shrink-0">
                    <Clock className="h-3 w-3" />
                    {fmtAgo(job.started_at || job.submitted_at)}
                    <span>·</span>
                    <span>{pct}%</span>
                  </div>
                </div>
                <Progress value={pct} />
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 max-h-40 overflow-y-auto pt-1">
                  {job.cities.map((c, i) => {
                    const result = job.completed.find(
                      (r) => r.countryCode === c.countryCode && r.city === c.city
                    );
                    const status = result?.status || (job.current_city === `${c.countryCode}/${c.city}` ? "running" : "queued");
                    return (
                      <div
                        key={`${c.countryCode}-${c.city}-${i}`}
                        title={result?.error || (result?.planId ? `plan: ${result.planId}` : status)}
                        className={`text-[10px] font-mono px-1.5 py-1 rounded border truncate ${
                          status === "done"
                            ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
                            : status === "running"
                            ? "bg-primary/10 border-primary/40 text-primary animate-pulse"
                            : status === "error"
                            ? "bg-destructive/10 border-destructive/30 text-destructive"
                            : "bg-muted border-border text-muted-foreground"
                        }`}
                      >
                        {c.countryCode} · {c.city}
                      </div>
                    );
                  })}
                </div>
                <div className="text-[10px] text-muted-foreground flex items-center gap-3 flex-wrap">
                  <span>id: <code>{job.id.slice(0, 8)}</code></span>
                  <span>heartbeat: {fmtAgo(job.last_heartbeat)} назад</span>
                  <span>ok: {job.completed_count} / fail: {job.failed_count}</span>
                  <Button size="sm" variant="destructive" className="h-7 ml-auto" onClick={() => stopJob(job.id)}>
                    Остановить
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Recent jobs */}
      {recentJobs.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <h4 className="text-sm font-semibold">Последние ({recentJobs.length})</h4>
          <div className="space-y-1">
            {recentJobs.map((job) => {
              const isFail = job.status === "failed";
              const total = job.total_plans;
              const done = job.completed_count + job.failed_count;
              return (
                <div
                  key={job.id}
                  className={`text-xs flex items-center gap-2 px-2 py-1.5 rounded border ${
                    isFail
                      ? "bg-destructive/5 border-destructive/30"
                      : "bg-emerald-500/5 border-emerald-500/30"
                  }`}
                  title={job.error || job.id}
                >
                  {isFail ? (
                    <AlertCircle className="h-3.5 w-3.5 text-destructive shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  )}
                  <span className="font-medium">{job.mode}</span>
                  <span className="text-muted-foreground">
                    {job.completed_count} ok / {job.failed_count} fail / {total} всего
                  </span>
                  <span className="ml-auto text-muted-foreground">
                    {fmtAgo(job.finished_at || job.submitted_at)} назад
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
