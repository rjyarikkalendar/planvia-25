// TEMP — admin audit for broken/missing photo URLs in places.photos.
import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Play, RefreshCw, ImageOff } from "lucide-react";

interface AuditResponse {
  scanned_range?: { offset: number; limit: number; total_with_photos: number | null };
  checked_places?: number;
  checked_urls?: number;
  broken_urls?: number;
  status_totals?: Record<string, number>;
  places_with_any_broken?: number;
  places_all_broken?: number;
  marked_updated?: number;
  sample?: Array<{ id: string; name: string; broken: number; total: number; goodLeft: number }>;
  all_broken_ids?: string[];
}

export const AuditPlaceImagesCard = () => {
  const [limit, setLimit] = useState(500);
  const [offset, setOffset] = useState(0);
  const [concurrency, setConcurrency] = useState(10);
  const [markBroken, setMarkBroken] = useState(false);
  const [running, setRunning] = useState(false);
  const [response, setResponse] = useState<AuditResponse | null>(null);

  const run = async () => {
    setRunning(true);
    setResponse(null);
    try {
      const { data, error } = await supabase.functions.invoke("audit-place-images", {
        body: { limit, offset, concurrency, markBroken },
      });
      if (error) throw error;
      setResponse(data as AuditResponse);
      const d = data as AuditResponse;
      toast.success(`Checked ${d.checked_urls ?? 0} URLs, broken: ${d.broken_urls ?? 0}`);
    } catch (err: any) {
      toast.error("Audit error: " + (err?.message || String(err)));
    } finally {
      setRunning(false);
    }
  };

  return (
    <Card className="border-blue-300 bg-blue-50/40 dark:bg-blue-950/10">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ImageOff className="h-5 w-5 text-blue-600" />
          Audit place images (TEMP)
        </CardTitle>
        <CardDescription>
          HEAD-check each URL in <code>places.photos</code>. Finds 404 errors and bucket failures.
          The <code>markBroken</code> option removes broken URLs from the array (or clears it) so backfill can pick them up.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-3 flex-wrap items-end">
          <div>
            <Label className="text-xs">limit</Label>
            <Input type="number" value={limit} onChange={e => setLimit(Number(e.target.value))}
              className="w-24" min={1} max={2000} />
          </div>
          <div>
            <Label className="text-xs">offset</Label>
            <Input type="number" value={offset} onChange={e => setOffset(Number(e.target.value))}
              className="w-24" min={0} />
          </div>
          <div>
            <Label className="text-xs">concurrency</Label>
            <Input type="number" value={concurrency} onChange={e => setConcurrency(Number(e.target.value))}
              className="w-24" min={1} max={30} />
          </div>
          <div className="flex items-center gap-2">
            <Switch id="mark" checked={markBroken} onCheckedChange={setMarkBroken} />
            <Label htmlFor="mark" className="text-xs">markBroken</Label>
          </div>
          <Button onClick={run} disabled={running}>
            {running ? <RefreshCw className="h-4 w-4 mr-1 animate-spin" /> : <Play className="h-4 w-4 mr-1" />}
            Start audit
          </Button>
          {response?.scanned_range && (
            <Button variant="outline" onClick={() => setOffset(offset + limit)} disabled={running}>
              Next batch →
            </Button>
          )}
        </div>

        {response && (
          <div className="space-y-3 text-sm">
            <div className="flex gap-2 flex-wrap">
              <Badge variant="outline">places: {response.checked_places}</Badge>
              <Badge variant="outline">URL: {response.checked_urls}</Badge>
              <Badge variant={response.broken_urls ? "destructive" : "outline"}>
                broken URLs: {response.broken_urls}
              </Badge>
              <Badge variant="outline">places with broken URLs: {response.places_with_any_broken}</Badge>
              <Badge variant="outline">all URLs broken: {response.places_all_broken}</Badge>
              {response.marked_updated ? <Badge>updated: {response.marked_updated}</Badge> : null}
              {response.scanned_range?.total_with_photos != null && (
                <Badge variant="secondary">
                  total with photos in database: {response.scanned_range.total_with_photos}
                </Badge>
              )}
            </div>
            {response.status_totals && (
              <div className="flex gap-2 flex-wrap">
                {Object.entries(response.status_totals).map(([k, v]) => (
                  <Badge key={k} variant="secondary">{k}: {v}</Badge>
                ))}
              </div>
            )}
            {response.sample && response.sample.length > 0 && (
              <pre className="text-xs bg-muted p-2 rounded max-h-64 overflow-auto">
                {JSON.stringify(response.sample, null, 2)}
              </pre>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
