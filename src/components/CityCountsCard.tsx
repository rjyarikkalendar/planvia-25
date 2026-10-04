import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";

type CountryRow = { code: string; name: string };
type CountRow = { country_code: string; cities: number };

const CityCountsCard = () => {
  const [filter, setFilter] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["city-counts-by-country"],
    queryFn: async () => {
      const [{ data: counts, error: countsError }, { data: countries, error: countriesError }] =
        await Promise.all([
          supabase.rpc("city_counts_by_country"),
          supabase.from("geo_countries").select("code, name"),
        ]);
      if (countsError) throw countsError;
      if (countriesError) throw countriesError;

      const names = new Map((countries as CountryRow[]).map((c) => [c.code, c.name]));
      const rows = ((counts as CountRow[]) || []).map((r) => ({
        code: r.country_code,
        name: names.get(r.country_code) || r.country_code,
        cities: Number(r.cities),
      }));
      rows.sort((a, b) => b.cities - a.cities || a.name.localeCompare(b.name));
      return rows;
    },
    staleTime: 60_000,
  });

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return data || [];
    return (data || []).filter(
      (r) => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)
    );
  }, [data, filter]);

  const totalCities = useMemo(
    () => (data || []).reduce((sum, r) => sum + r.cities, 0),
    [data]
  );
  const maxCities = useMemo(
    () => Math.max(1, ...(data || []).map((r) => r.cities)),
    [data]
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Города по странам</CardTitle>
        <CardDescription>
          {isLoading
            ? "Загрузка статистики…"
            : `${(data || []).length} стран · ${totalCities.toLocaleString("ru-RU")} городов в базе`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Input
          placeholder="Поиск страны…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-6 w-full" />
            ))}
          </div>
        ) : error ? (
          <p className="text-sm text-destructive">Не удалось загрузить статистику</p>
        ) : (
          <ScrollArea className="h-[360px] pr-3">
            <ul className="space-y-1.5">
              {filtered.map((r) => (
                <li key={r.code} className="flex items-center gap-3 text-sm">
                  <span className="w-10 shrink-0 font-mono text-xs text-muted-foreground">
                    {r.code}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  <span className="relative h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-muted">
                    <span
                      className="absolute inset-y-0 left-0 rounded-full bg-primary"
                      style={{ width: `${Math.max(2, (r.cities / maxCities) * 100)}%` }}
                    />
                  </span>
                  <span className="w-14 shrink-0 text-right tabular-nums">
                    {r.cities.toLocaleString("ru-RU")}
                  </span>
                </li>
              ))}
              {filtered.length === 0 && (
                <li className="text-sm text-muted-foreground">Ничего не найдено</li>
              )}
            </ul>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
};

export default CityCountsCard;
