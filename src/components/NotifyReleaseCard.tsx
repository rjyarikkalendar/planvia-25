import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export const NotifyReleaseCard = () => {
  const today = new Date().toISOString().slice(0, 10);
  const [version, setVersion] = useState(today);
  const [summary, setSummary] = useState("");
  const [url, setUrl] = useState(`https://yourplanvia.com/releases/${today}`);
  const [loading, setLoading] = useState(false);

  const send = async () => {
    if (!summary.trim()) {
      toast.error("Введите summary");
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke("notify-release", {
        body: { version, summary, url: url || undefined },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      toast.success("Отправлено в Telegram");
    } catch (e: any) {
      toast.error(`Ошибка: ${e.message || e}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notify release (Telegram)</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <label className="text-sm text-muted-foreground">Version</label>
          <Input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="2026-07-10" />
        </div>
        <div>
          <label className="text-sm text-muted-foreground">Summary</label>
          <Textarea
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            rows={6}
            placeholder="Что обновили..."
          />
        </div>
        <div>
          <label className="text-sm text-muted-foreground">URL (optional)</label>
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." />
        </div>
        <Button onClick={send} disabled={loading}>
          {loading ? "Отправка..." : "Отправить в Telegram"}
        </Button>
      </CardContent>
    </Card>
  );
};

export default NotifyReleaseCard;
