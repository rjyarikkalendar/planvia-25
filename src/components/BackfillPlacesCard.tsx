// TEMP — remove after backfill is finished.
// Admin-only card that runs the backfill-places edge function.
import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Play, RefreshCw, Copy, Database } from "lucide-react";

interface BackfillResult {
  placeId: string;
  status: string;
  photos?: number;
  gid?: string;
  into?: string;
  error?: string;
}

interface BackfillResponse {
  processed?: number;
  summary?: Record<string, number>;
  results?: BackfillResult[];
  dryRun?: boolean;
  candidates?: number;
  ids?: string[];
}

export const BackfillPlacesCard = () => {
  const [limit, setLimit] = useState(30);
  const [concurrency, setConcurrency] = useState(4);
  const [dryRun, setDryRun] = useState(false);
  const [running, setRunning] = useState(false);
  const [response, setResponse] = useState<BackfillResponse | null>(null);

  const run = async () => {
    setRunning(true);
    setResponse(null);
    try {
      const { data, error } = await supabase.functions.invoke("backfill-places", {
        body: { limit, concurrency, dryRun },
      });
      if (error) throw error;
      setResponse(data as BackfillResponse);
      toast.success(dryRun ? `Найдено кандидатов: ${data?.candidates ?? 0}` : `Обработано: ${data?.processed ?? 0}`);
    } catch (err: any) {
      toast.error("Backfill error: " + (err?.message || String(err)));
    } finally {
      setRunning(false);
    }
  };

  const copyIds = (ids: string[]) => {
    navigator.clipboard.writeText(ids.join("\n"));
    toast.success(`Скопировано ${ids.length} placeId в буфер`);
  };

  const ids = response?.results?.map(r => r.placeId) || response?.ids || [];

  return (
    <Card className="border-orange-300 bg-orange-50/40 dark:bg-orange-950/10">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Database className="h-5 w-5 text-orange-600" />
          Backfill places (TEMP)
        </CardTitle>
        <CardDescription>
          Пилот: обогатить места без google_place_id или фото (созданные с 2026-05-08).
          Все фото качаются в bucket <code>images</code>, в БД пишутся только Storage URL.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-3 flex-wrap items-end">
          <div>
            <Label className="text-xs">limit</Label>
            <Input
              type="number"
              value={limit}
              onChange={e => setLimit(Number(e.target.value))}
              className="w-24"
              min={1}
              max={100}
            />
          </div>
          <div>
            <Label className="text-xs">concurrency</Label>
            <Input
              type="number"
              value={concurrency}
              onChange={e => setConcurrency(Number(e.target.value))}
              className="w-24"
              min={1}
              max={8}
            />
          </div>
          <div className="flex items-center gap-2">
            <Switch id="dry" checked={dryRun} onCheckedChange={setDryRun} />
            <Label htmlFor="dry" className="text-xs">dryRun</Label>
          </div>
          <Button onClick={run} disabled={running}>
            {running ? <RefreshCw className="h-4 w-4 mr-1 animate-spin" /> : <Play className="h-4 w-4 mr-1" />}
            Запустить backfill
          </Button>
        </div>

        {response && (
          <div className="space-y-3 text-sm">
            {response.summary && (
              <div className="flex gap-2 flex-wrap">
                {Object.entries(response.summary).map(([k, v]) => (
                  <Badge key={k} variant="outline">{k}: {v}</Badge>
                ))}
              </div>
            )}

            {ids.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-muted-foreground">
                    Затронутые placeId ({ids.length}):
                  </span>
                  <Button size="sm" variant="ghost" onClick={() => copyIds(ids)}>
                    <Copy className="h-3 w-3 mr-1" /> Copy IDs
                  </Button>
                </div>
                <pre className="text-xs bg-muted p-2 rounded max-h-64 overflow-auto">
                  {JSON.stringify(response.results ?? response.ids, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
