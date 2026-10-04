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
  serpapi_calls?: Record<string, number>;
  results?: BackfillResult[];
  dryRun?: boolean;
  candidates?: number;
  ids?: string[];
}

export const BackfillPlacesCard = () => {
  const [limit, setLimit] = useState(100);
  const [concurrency, setConcurrency] = useState(6);
  const [dryRun, setDryRun] = useState(false);
  const [running, setRunning] = useState(false);
  const [response, setResponse] = useState<BackfillResponse | null>(null);
  const [runAll, setRunAll] = useState(false);
  const [progress, setProgress] = useState<{ batches: number; totals: Record<string, number> } | null>(null);
  const [stopFlag, setStopFlag] = useState(false);

  const runOnce = async () => {
    const { data, error } = await supabase.functions.invoke("backfill-places", {
      body: { limit, concurrency, dryRun },
    });
    if (error) throw error;
    return data as BackfillResponse;
  };

  const run = async () => {
    setRunning(true);
    setResponse(null);
    setProgress(null);
    setStopFlag(false);
    try {
      if (!runAll || dryRun) {
        const data = await runOnce();
        setResponse(data);
        toast.success(dryRun ? `Candidates found: ${data?.candidates ?? 0}` : `Processed: ${data?.processed ?? 0}`);
        return;
      }
      // Loop until backend returns 0 processed or nothing new to do.
      const totals: Record<string, number> = {};
      let batches = 0;
      let lastData: BackfillResponse | null = null;
      // Safety cap
      for (let i = 0; i < 100; i++) {
        if (stopFlag) break;
        const data = await runOnce();
        lastData = data;
        batches++;
        for (const [k, v] of Object.entries(data.summary || {})) {
          totals[k] = (totals[k] || 0) + (v as number);
        }
        setProgress({ batches, totals: { ...totals } });
        if (!data.processed || data.processed === 0) break;
        // Skip if only "already_enriched" — nothing more to fix
        const summary = data.summary || {};
        const useful = Object.entries(summary)
          .filter(([k]) => k !== "already_enriched" && k !== "not_found")
          .reduce((s, [, v]) => s + (v as number), 0);
        if (useful === 0) break;
      }
      setResponse(lastData);
      toast.success(`Done. Batches: ${batches}`);
    } catch (err: any) {
      toast.error("Backfill error: " + (err?.message || String(err)));
    } finally {
      setRunning(false);
    }
  };

  const copyIds = (ids: string[]) => {
    navigator.clipboard.writeText(ids.join("\n"));
    toast.success(`Copied ${ids.length} place IDs to clipboard`);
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
          Enrich places missing a google_place_id or photos (since 2026-05-08).
          Photos are downloaded to bucket <code>images</code>, only Storage URLs are written to the database.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-3 flex-wrap items-end">
          <div>
            <Label className="text-xs">limit (batch)</Label>
            <Input
              type="number"
              value={limit}
              onChange={e => setLimit(Number(e.target.value))}
              className="w-24"
              min={1}
              max={500}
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
          <div className="flex items-center gap-2">
            <Switch id="all" checked={runAll} onCheckedChange={setRunAll} />
            <Label htmlFor="all" className="text-xs">runAll (loop)</Label>
          </div>
          <Button onClick={run} disabled={running}>
            {running ? <RefreshCw className="h-4 w-4 mr-1 animate-spin" /> : <Play className="h-4 w-4 mr-1" />}
            Start backfill
          </Button>
          {running && runAll && (
            <Button variant="outline" onClick={() => setStopFlag(true)}>Stop</Button>
          )}
        </div>

        {progress && (
          <div className="flex gap-2 flex-wrap text-sm">
            <Badge>batches: {progress.batches}</Badge>
            {Object.entries(progress.totals).map(([k, v]) => (
              <Badge key={k} variant="secondary">{k}: {v}</Badge>
            ))}
          </div>
        )}


        {response && (
          <div className="space-y-3 text-sm">
            {response.summary && (
              <div className="flex gap-2 flex-wrap">
                {Object.entries(response.summary).map(([k, v]) => (
                  <Badge key={k} variant="outline">{k}: {v}</Badge>
                ))}
              </div>
            )}
            {response.serpapi_calls && (
              <div className="flex gap-2 flex-wrap items-center">
                <span className="text-xs text-muted-foreground">SerpAPI:</span>
                {Object.entries(response.serpapi_calls).map(([k, v]) => (
                  <Badge key={k} variant="secondary">{k}: {v}</Badge>
                ))}
              </div>
            )}

            {ids.length > 0 && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-muted-foreground">
                    Affected place IDs ({ids.length}):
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
