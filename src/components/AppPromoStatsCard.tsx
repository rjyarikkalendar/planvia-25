import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { RefreshCw } from "lucide-react";

type Row = { event_type: string; platform: string | null; page_path: string | null; created_at: string };
const RANGES = [7, 30, 90] as const;

export const AppPromoStatsCard = () => {
  const [days, setDays] = useState<number>(30);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    const since = new Date(Date.now() - days * 864e5).toISOString();
    const { data } = await (supabase.from as any)("app_promo_events")
      .select("event_type, platform, page_path, created_at")
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(5000);
    setRows((data as Row[]) || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [days]);

  const count = (type: string, list = rows) => list.filter((r) => r.event_type === type).length;
  const impressions = count("impression");
  const clicks = count("click");
  const ctr = impressions ? ((clicks / impressions) * 100).toFixed(1) : "0";

  const byPlatform = ["ios", "desktop"].map((p) => {
    const list = rows.filter((r) => r.platform === p);
    return { p, imp: count("impression", list), clk: count("click", list) };
  });

  const pages = Object.entries(
    rows.filter((r) => r.event_type === "click").reduce<Record<string, number>>((acc, r) => {
      const key = (r.page_path || "/").replace(/\/[0-9a-f-]{36}$/i, "/:id");
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {}),
  ).sort((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle>iOS app banner</CardTitle>
          <CardDescription>Показы и клики по кнопке «Скачать iOS app»</CardDescription>
        </div>
        <div className="flex gap-1">
          {RANGES.map((d) => (
            <Button key={d} size="sm" variant={d === days ? "default" : "outline"} onClick={() => setDays(d)}>{d}д</Button>
          ))}
          <Button size="sm" variant="ghost" onClick={load} disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /></Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[["Показы", impressions], ["Клики", clicks], ["CTR", `${ctr}%`], ["Закрыли", count("dismiss")]].map(([l, v]) => (
            <div key={l as string} className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">{l}</p>
              <p className="text-2xl font-semibold">{v}</p>
            </div>
          ))}
        </div>
        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="font-medium mb-1">По устройствам</p>
            {byPlatform.map(({ p, imp, clk }) => (
              <p key={p} className="text-muted-foreground">{p === "ios" ? "iPhone/iPad" : "Компьютер"}: {imp} показов · {clk} кликов</p>
            ))}
          </div>
          <div>
            <p className="font-medium mb-1">Топ страниц по кликам</p>
            {pages.length === 0 ? <p className="text-muted-foreground">Пока нет кликов</p> :
              pages.map(([path, n]) => <p key={path} className="text-muted-foreground truncate">{path} — {n}</p>)}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
