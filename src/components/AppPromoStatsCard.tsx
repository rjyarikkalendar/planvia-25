import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { supabase } from "@/integrations/supabase/client";
import { RefreshCw } from "lucide-react";

type Row = { event_type: string; platform: string | null; page_path: string | null; created_at: string };
const RANGES: { label: string; days: number | null }[] = [
  { label: "7d", days: 7 },
  { label: "30d", days: 30 },
  { label: "90d", days: 90 },
  { label: "All", days: null },
];
const PLATFORMS = [
  { id: "all", label: "All" },
  { id: "ios", label: "iPhone/iPad" },
  { id: "desktop", label: "Desktop" },
];

const normPath = (p: string | null) =>
  (p || "/").replace(/\/[0-9a-f-]{36}(?=\/|$)/gi, "/:id").replace(/\/releases\/[\d-]+/, "/releases/:date");

export const AppPromoStatsCard = () => {
  const [days, setDays] = useState<number | null>(30);
  const [platformFilter, setPlatformFilter] = useState("all");
  const [pageFilter, setPageFilter] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    let q = (supabase.from as any)("app_promo_events")
      .select("event_type, platform, page_path, created_at")
      .order("created_at", { ascending: false })
      .limit(20000);
    if (days) q = q.gte("created_at", new Date(Date.now() - days * 864e5).toISOString());
    const { data } = await q;
    setRows((data as Row[]) || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [days]);

  const filtered = useMemo(
    () => rows.filter((r) => platformFilter === "all" || r.platform === platformFilter),
    [rows, platformFilter],
  );

  const totals = useMemo(() => {
    const t = { impression: 0, click: 0, dismiss: 0 };
    filtered.forEach((r) => { if (r.event_type in t) t[r.event_type as keyof typeof t]++; });
    return t;
  }, [filtered]);
  const ctr = totals.impression ? ((totals.click / totals.impression) * 100).toFixed(1) : "0";

  const pages = useMemo(() => {
    const map: Record<string, { imp: number; clk: number; dis: number }> = {};
    filtered.forEach((r) => {
      const k = normPath(r.page_path);
      map[k] ||= { imp: 0, clk: 0, dis: 0 };
      if (r.event_type === "impression") map[k].imp++;
      else if (r.event_type === "click") map[k].clk++;
      else if (r.event_type === "dismiss") map[k].dis++;
    });
    const q = pageFilter.trim().toLowerCase();
    return Object.entries(map)
      .filter(([p]) => !q || p.toLowerCase().includes(q))
      .sort((a, b) => b[1].imp + b[1].clk - (a[1].imp + a[1].clk));
  }, [filtered, pageFilter]);

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle>iOS app banner</CardTitle>
            <CardDescription>Impressions, clicks, and dismissals of the iOS app banner by page</CardDescription>
          </div>
          <Button size="sm" variant="ghost" onClick={load} disabled={loading} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-border p-0.5">
            {RANGES.map((r) => (
              <Button key={r.label} size="sm" variant={r.days === days ? "default" : "ghost"} className="h-7 px-2.5" onClick={() => setDays(r.days)}>
                {r.label}
              </Button>
            ))}
          </div>
          <div className="flex rounded-md border border-border p-0.5">
            {PLATFORMS.map((p) => (
              <Button key={p.id} size="sm" variant={p.id === platformFilter ? "default" : "ghost"} className="h-7 px-2.5" onClick={() => setPlatformFilter(p.id)}>
                {p.label}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {([["Impressions", totals.impression], ["Clicks", totals.click], ["CTR", `${ctr}%`], ["Dismissals", totals.dismiss]] as const).map(([l, v]) => (
            <div key={l} className="rounded-lg border border-border bg-muted/40 p-3">
              <p className="text-xs text-muted-foreground">{l}</p>
              <p className="text-2xl font-semibold tabular-nums">{v}</p>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">By page</p>
            <Input value={pageFilter} onChange={(e) => setPageFilter(e.target.value)} placeholder="Filter by page…" className="h-8 max-w-[220px]" />
          </div>
          <div className="rounded-lg border border-border">
            <div className="grid grid-cols-[1fr_64px_64px_64px_64px] gap-2 border-b border-border bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground">
              <span>Page</span><span className="text-right">Impressions</span><span className="text-right">Clicks</span><span className="text-right">CTR</span><span className="text-right">Dismissals</span>
            </div>
            <ScrollArea className="h-[260px]">
              {pages.length === 0 ? (
                <p className="px-3 py-4 text-sm text-muted-foreground">No data for this period</p>
              ) : pages.map(([path, s]) => (
                <div key={path} className="grid grid-cols-[1fr_64px_64px_64px_64px] gap-2 border-b border-border/60 px-3 py-1.5 text-sm last:border-0">
                  <span className="truncate font-mono text-xs leading-5" title={path}>{path}</span>
                  <span className="text-right tabular-nums">{s.imp}</span>
                  <span className="text-right tabular-nums">{s.clk}</span>
                  <span className="text-right tabular-nums text-muted-foreground">{s.imp ? `${((s.clk / s.imp) * 100).toFixed(0)}%` : "—"}</span>
                  <span className="text-right tabular-nums text-muted-foreground">{s.dis}</span>
                </div>
              ))}
            </ScrollArea>
          </div>
          <p className="text-xs text-muted-foreground">One impression is counted per visit on the page where the banner first appears.</p>
        </div>
      </CardContent>
    </Card>
  );
};
