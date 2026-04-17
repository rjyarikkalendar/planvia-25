import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Activity, Clock, MapPin, AlertCircle, CheckCircle2 } from "lucide-react";

interface ActivePlan {
  id: string;
  name: string;
  generation_status: string;
  days_generated: number | null;
  total_days_planned: number | null;
  generation_error: string | null;
  location: any;
  location_region: string | null;
  created_at: string;
  updated_at: string;
}

interface RecentPlan {
  id: string;
  name: string;
  generation_status: string;
  generation_error: string | null;
  created_at: string;
  updated_at: string;
}

const POLL_MS = 5000;
const RECENT_LIMIT = 10;
const RECENT_WINDOW_MIN = 60;

const fmtAgo = (iso: string) => {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
};

const cityFromLocation = (loc: any, region: string | null): string | null => {
  if (!loc) return region || null;
  if (typeof loc === "string") return loc;
  return loc.city || loc.name || loc.title || region || null;
};

/**
 * Live status panel showing what plans are currently being generated
 * (streaming/pending) and recently completed/failed plans. Polls every 5s.
 *
 * Used in both /admin/plans and /admin/sync to give a real-time view of
 * cache-warming activity across the system.
 */
export const LiveGenerationStatus = () => {
  const [active, setActive] = useState<ActivePlan[]>([]);
  const [recent, setRecent] = useState<RecentPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [, setTick] = useState(0);

  const fetchData = async () => {
    const [{ data: a }, { data: r }] = await Promise.all([
      supabase
        .from("trip_plans")
        .select(
          "id, name, generation_status, days_generated, total_days_planned, generation_error, location, location_region, created_at, updated_at"
        )
        .in("generation_status", ["pending", "streaming"])
        .order("updated_at", { ascending: false })
        .limit(20),
      supabase
        .from("trip_plans")
        .select(
          "id, name, generation_status, generation_error, created_at, updated_at"
        )
        .gte(
          "updated_at",
          new Date(Date.now() - RECENT_WINDOW_MIN * 60 * 1000).toISOString()
        )
        .order("updated_at", { ascending: false })
        .limit(RECENT_LIMIT),
    ]);
    setActive((a as any) || []);
    setRecent((r as any) || []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
    const iv = window.setInterval(fetchData, POLL_MS);
    // Re-render every second so "ago" timers update smoothly
    const tickIv = window.setInterval(() => setTick((x) => x + 1), 1000);
    return () => {
      window.clearInterval(iv);
      window.clearInterval(tickIv);
    };
  }, []);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="h-5 w-5 text-primary" />
          Текущая активность генерации
          {active.length > 0 && (
            <Badge variant="secondary" className="ml-1">
              {active.length} активных
            </Badge>
          )}
        </CardTitle>
        <CardDescription>
          Планы, генерируемые прямо сейчас, и последние завершённые за{" "}
          {RECENT_WINDOW_MIN} мин. Обновляется каждые 5 сек.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* Active plans */}
        <section className="space-y-2">
          <h4 className="text-sm font-semibold flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
            Сейчас генерируется
          </h4>
          {loading ? (
            <p className="text-xs text-muted-foreground">Загрузка...</p>
          ) : active.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Нет активных задач генерации
            </p>
          ) : (
            <div className="space-y-2">
              {active.map((plan) => {
                const total = plan.total_days_planned ?? 0;
                const gen = plan.days_generated ?? 0;
                const pct =
                  total > 0 ? Math.round((gen / total) * 100) : 0;
                const city = cityFromLocation(plan.location, plan.location_region);
                return (
                  <div
                    key={plan.id}
                    className="border rounded-md p-3 bg-card space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0 flex-1">
                        <div className="font-medium text-sm truncate">
                          {plan.name}
                        </div>
                        <div className="flex items-center gap-3 text-[11px] text-muted-foreground mt-0.5 flex-wrap">
                          {city && (
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {city}
                            </span>
                          )}
                          <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {fmtAgo(plan.created_at)} назад
                          </span>
                          <code className="text-[10px] opacity-70">
                            {plan.id.slice(0, 8)}
                          </code>
                        </div>
                      </div>
                      <Badge
                        variant={
                          plan.generation_status === "streaming"
                            ? "default"
                            : "secondary"
                        }
                        className="shrink-0"
                      >
                        {plan.generation_status}
                      </Badge>
                    </div>
                    {total > 0 && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>
                            День {gen} из {total}
                          </span>
                          <span>{pct}%</span>
                        </div>
                        <Progress value={pct} className="h-1.5" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent completions */}
        <section className="space-y-2">
          <h4 className="text-sm font-semibold">
            Последние за {RECENT_WINDOW_MIN} мин
          </h4>
          {recent.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Нет недавно завершённых планов
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-1.5">
              {recent.map((p) => {
                const isFail =
                  p.generation_status === "failed" || !!p.generation_error;
                return (
                  <div
                    key={p.id}
                    title={p.generation_error || p.id}
                    className={`text-[11px] flex items-center gap-2 px-2 py-1.5 rounded border truncate ${
                      isFail
                        ? "bg-destructive/10 border-destructive/30 text-destructive"
                        : "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
                    }`}
                  >
                    {isFail ? (
                      <AlertCircle className="h-3 w-3 shrink-0" />
                    ) : (
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                    )}
                    <span className="truncate flex-1">{p.name}</span>
                    <span className="opacity-70 shrink-0">
                      {fmtAgo(p.updated_at)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </CardContent>
    </Card>
  );
};
