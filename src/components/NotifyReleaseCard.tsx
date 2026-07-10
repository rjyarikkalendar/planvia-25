import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const releaseFiles = import.meta.glob("/docs/releases/*.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

const releases = Object.entries(releaseFiles)
  .map(([path, content]) => ({
    date: path.split("/").pop()!.replace(/\.md$/, ""),
    content,
  }))
  .sort((a, b) => b.date.localeCompare(a.date));

export const NotifyReleaseCard = () => {
  const latest = useMemo(() => releases[0], []);
  const [loading, setLoading] = useState(false);
  const [lastSummary, setLastSummary] = useState<string | null>(null);

  const send = async () => {
    if (!latest) {
      toast.error("Нет релиз-ноутов в docs/releases");
      return;
    }
    setLoading(true);
    setLastSummary(null);
    try {
      const url = `https://yourplanvia.com/releases/${latest.date}`;
      const { data, error } = await supabase.functions.invoke("notify-release", {
        body: { version: latest.date, url, markdown: latest.content },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      setLastSummary((data as any)?.summary ?? null);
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
        {latest ? (
          <div className="text-sm text-muted-foreground">
            Последний релиз: <span className="font-medium text-foreground">{latest.date}</span>
            <div className="mt-1">
              Ссылка:{" "}
              <a
                className="text-primary hover:underline"
                href={`https://yourplanvia.com/releases/${latest.date}`}
                target="_blank"
                rel="noreferrer"
              >
                yourplanvia.com/releases/{latest.date}
              </a>
            </div>
            <div className="mt-1">Саммари сгенерируется AI из содержимого релиз-ноута.</div>
          </div>
        ) : (
          <div className="text-sm text-destructive">Нет файлов в docs/releases</div>
        )}
        <Button onClick={send} disabled={loading || !latest}>
          {loading ? "Генерация и отправка..." : "Отправить в Telegram"}
        </Button>
        {lastSummary && (
          <div className="rounded-md border p-3 text-sm whitespace-pre-wrap">
            <div className="text-xs text-muted-foreground mb-1">Отправленное саммари:</div>
            {lastSummary}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default NotifyReleaseCard;
