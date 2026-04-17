import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Globe2, Loader2 } from "lucide-react";

interface BulkJobCountry {
  code: string;
  status: "queued" | "running" | "done" | "error";
  cityCount?: number;
  error?: string;
  startedAt?: number;
  finishedAt?: number;
}

interface BulkJobSummary {
  jobId: string;
  startedAt: number;
  done: boolean;
  total: number;
  completed: number;
}

interface BulkJobDetail {
  jobId: string;
  done: boolean;
  total: number;
  completed: number;
  countries: BulkJobCountry[];
}

const POLL_MS = 5000;

const fmtAgo = (ms: number) => {
  const diff = Math.max(0, Date.now() - ms);
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
};

/**
 * Live status panel for the bulk-sync-cities background job.
 * Polls bulk-sync-cities (action=status) every 5s, picks the most recent
 * not-done job (or the latest one if all are done) and shows which country
 * is currently being processed plus per-country status grid.
 */
export const LiveCitySyncStatus = () => {
  const [job, setJob] = useState<BulkJobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasAny, setHasAny] = useState(false);

  const fetchData = async () => {
    try {
      // Read directly from bulk_sync_jobs — bypasses edge worker
      // load-balancer (in-memory was not visible across worker instances).
      const { data: rows, error } = await supabase
        .from("bulk_sync_jobs" as any)
        .select("id, started_at, done, total, countries")
        .order("started_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      const jobs = (rows || []) as any[];
      setHasAny(jobs.length > 0);
      if (jobs.length === 0) {
        setJob(null);
        setLoading(false);
        return;
      }
      const running = jobs.filter((j) => !j.done);
      const target = running.length > 0 ? running[0] : jobs[0];
      const countries = (target.countries || []) as BulkJobCountry[];
      const completed = countries.filter(
        (c) => c.status === "done" || c.status === "error",
      ).length;
      setJob({
        jobId: target.id,
        done: target.done,
        total: target.total,
        completed,
        countries,
      });
    } catch (e) {
      console.warn("[LiveCitySyncStatus] poll failed", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const iv = window.setInterval(fetchData, POLL_MS);
    return () => window.clearInterval(iv);
  }, []);

  const running = job?.countries.find((c) => c.status === "running");
  const queued = job?.countries.filter((c) => c.status === "queued") || [];
  const pct = job
    ? Math.round((job.completed / Math.max(job.total, 1)) * 100)
    : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Globe2 className="h-5 w-5 text-primary" />
          Догрузка городов (bulk-sync)
          {job && !job.done && (
            <Badge variant="default" className="ml-1 gap-1">
              <Loader2 className="h-3 w-3 animate-spin" />
              активна
            </Badge>
          )}
          {job && job.done && (
            <Badge variant="secondary" className="ml-1">
              завершена
            </Badge>
          )}
        </CardTitle>
        <CardDescription>
          Текущий статус фонового job по загрузке городов из Oxilor. Обновляется
          каждые 5 сек.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <p className="text-xs text-muted-foreground">Загрузка...</p>
        ) : !hasAny || !job ? (
          <p className="text-xs text-muted-foreground">
            Нет запущенных задач догрузки. Worker мог быть пересоздан — запустите
            новую через «Догрузить топ-50».
          </p>
        ) : (
          <>
            {/* Currently processing */}
            {running ? (
              <div className="border rounded-md p-3 bg-primary/5 border-primary/30">
                <div className="text-xs text-muted-foreground mb-1">
                  Сейчас грузится
                </div>
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  <span className="font-mono text-base font-semibold">
                    {running.code}
                  </span>
                  {running.startedAt && (
                    <span className="text-[11px] text-muted-foreground">
                      идёт {fmtAgo(running.startedAt)}
                    </span>
                  )}
                </div>
                {queued.length > 0 && (
                  <div className="text-[11px] text-muted-foreground mt-1.5">
                    В очереди: {queued.slice(0, 8).map((c) => c.code).join(", ")}
                    {queued.length > 8 ? ` …+${queued.length - 8}` : ""}
                  </div>
                )}
              </div>
            ) : job.done ? (
              <div className="text-xs text-muted-foreground">
                Все страны обработаны.
              </div>
            ) : (
              <div className="text-xs text-muted-foreground">
                Ожидание следующей страны...
              </div>
            )}

            {/* Overall progress */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">
                  {job.completed} / {job.total} стран
                </span>
                <span className="text-muted-foreground">{pct}%</span>
              </div>
              <Progress value={pct} className="h-2" />
            </div>

            {/* Per-country grid */}
            <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5 max-h-48 overflow-y-auto">
              {job.countries.map((c) => (
                <div
                  key={c.code}
                  title={
                    c.error ||
                    (c.cityCount != null ? `${c.cityCount} городов` : c.status)
                  }
                  className={`text-center text-[11px] font-mono px-1.5 py-1 rounded border ${
                    c.status === "done"
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
                      : c.status === "running"
                      ? "bg-primary/10 border-primary/40 text-primary animate-pulse"
                      : c.status === "error"
                      ? "bg-destructive/10 border-destructive/30 text-destructive"
                      : "bg-muted border-border text-muted-foreground"
                  }`}
                >
                  {c.code}
                  {c.cityCount != null && c.status === "done" && (
                    <div className="text-[9px] opacity-70 leading-none mt-0.5">
                      {c.cityCount}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
};
