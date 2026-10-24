import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { supabase } from "@/integrations/supabase/client";
import { RefreshCw } from "lucide-react";

type Stats = {
  days: number;
  totals: { users: number; plus: number };
  period: Record<string, number>;
  providers: Record<string, number>;
  daily: { date: string; signups: number; plans: number; anon_plans: number }[];
};

const RANGES = [7, 30, 90, 365];
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

export const UserAnalyticsCard = () => {
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    const { data, error } = await supabase.functions.invoke("admin-user-stats", { body: { days } });
    if (error) {
      const ctx: any = (error as any).context;
      setError(ctx?.text ? await ctx.text() : error.message);
    } else setStats(data as Stats);
    setLoading(false);
  };

  useEffect(() => { load(); }, [days]); // eslint-disable-line react-hooks/exhaustive-deps

  const p = stats?.period;
  const tiles: [string, string | number][] = stats && p ? [
    ["Total users", stats.totals.users],
    ["Active Plus", stats.totals.plus],
    [`New users (${days}d)`, p.new_users],
    [`Active users (${days}d)`, p.active_users],
    ["Plans created", p.plans_total],
    ["  by registered", p.plans_registered],
    ["  by anonymous", p.plans_anonymous],
    ["Failed plans", p.plans_failed],
    ["Anonymous devices", p.anonymous_devices],
    ["Users who created a plan", p.plan_creators],
    ["Concierge users", p.concierge_users],
    ["Concierge questions", p.concierge_questions],
  ] : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>User analytics</CardTitle>
        <CardDescription>Accounts, activity and plan creation from the app database. Visitor paths live in Google Analytics.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {RANGES.map((d) => (
            <Button key={d} size="sm" variant={d === days ? "default" : "outline"} onClick={() => setDays(d)}>{d}d</Button>
          ))}
          <Button size="sm" variant="ghost" onClick={load} disabled={loading} aria-label="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`} />
          </Button>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {!stats && !error && <p className="text-sm text-muted-foreground">Loading…</p>}
        {stats && p && (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {tiles.map(([label, value]) => (
                <div key={label} className="rounded-md border border-border p-3">
                  <div className="text-xs text-muted-foreground">{label.trim()}</div>
                  <div className="text-xl font-semibold">{value}</div>
                </div>
              ))}
            </div>
            <div className="rounded-md bg-muted/50 p-3 text-sm">
              <div className="font-medium">Funnel ({days}d)</div>
              <div className="text-muted-foreground">
                New users {p.new_users} → created a plan {p.new_users_with_plan} ({pct(p.new_users_with_plan, p.new_users)})
              </div>
              <div className="text-muted-foreground">
                Sign-up methods: {Object.entries(stats.providers).map(([k, v]) => `${k} ${v}`).join(", ") || "—"}
              </div>
            </div>
            <ScrollArea className="h-64 rounded-md border border-border">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-background text-left text-muted-foreground">
                  <tr><th className="p-2">Date</th><th className="p-2">Sign-ups</th><th className="p-2">Plans (registered)</th><th className="p-2">Plans (anonymous)</th></tr>
                </thead>
                <tbody>
                  {stats.daily.map((r) => (
                    <tr key={r.date} className="border-t border-border">
                      <td className="p-2">{r.date}</td><td className="p-2">{r.signups}</td><td className="p-2">{r.plans}</td><td className="p-2">{r.anon_plans}</td>
                    </tr>
                  ))}
                  {stats.daily.length === 0 && <tr><td className="p-2 text-muted-foreground" colSpan={4}>No activity in this period.</td></tr>}
                </tbody>
              </table>
            </ScrollArea>
          </>
        )}
      </CardContent>
    </Card>
  );
};
