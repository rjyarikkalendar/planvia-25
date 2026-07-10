import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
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

const todayIso = () => new Date().toISOString().slice(0, 10);

export const NotifyReleaseCard = () => {
  const latest = useMemo(() => releases[0], []);
  const [loading, setLoading] = useState(false);
  const [lastSummary, setLastSummary] = useState<string | null>(null);

  const [genLoading, setGenLoading] = useState(false);
  const [targetDate, setTargetDate] = useState(todayIso());
  const [notes, setNotes] = useState("");
  const [draft, setDraft] = useState<string | null>(null);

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

  const generate = async () => {
    setGenLoading(true);
    setDraft(null);
    try {
      const { data, error } = await supabase.functions.invoke("generate-release-note", {
        body: {
          previousMarkdown: latest?.content ?? null,
          previousDate: latest?.date ?? null,
          targetDate,
          notes,
        },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const md = (data as any)?.markdown as string;
      setDraft(md);
      toast.success("Черновик релиз-ноута готов");
    } catch (e: any) {
      toast.error(`Ошибка генерации: ${e.message || e}`);
    } finally {
      setGenLoading(false);
    }
  };

  const download = () => {
    if (!draft) return;
    const blob = new Blob([draft], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${targetDate}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copy = async () => {
    if (!draft) return;
    await navigator.clipboard.writeText(draft);
    toast.success("Скопировано");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Release notes → Telegram</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Send section */}
        <div className="space-y-3">
          <div className="text-sm font-medium">1. Отправить последний релиз в Telegram</div>
          {latest ? (
            <div className="text-sm text-muted-foreground">
              Последний файл: <span className="font-medium text-foreground">{latest.date}</span>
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
        </div>

        <div className="h-px bg-border" />

        {/* Generate section */}
        <div className="space-y-3">
          <div className="text-sm font-medium">2. Сгенерировать черновик нового релиз-ноута</div>
          <div className="text-xs text-muted-foreground">
            AI использует последний файл ({latest?.date ?? "—"}) как эталон стиля. Опишите ниже
            что изменилось с прошлого релиза — можно кратко, тегами, ссылками на PR/задачи. Если
            оставить пусто, AI сгенерирует шаблон с плейсхолдерами.
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-muted-foreground w-24">Дата релиза</label>
            <Input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="max-w-[200px]"
            />
          </div>
          <Textarea
            placeholder="Например:&#10;- добавили генератор релиз-ноутов через AI&#10;- footer со ссылками на /about, /support на Home и Auth&#10;- фикс роутинга /releases/:date"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={8}
          />
          <div className="flex gap-2">
            <Button onClick={generate} disabled={genLoading}>
              {genLoading ? "Генерация..." : "Сгенерировать черновик"}
            </Button>
            {draft && (
              <>
                <Button variant="outline" onClick={copy}>
                  Скопировать
                </Button>
                <Button variant="outline" onClick={download}>
                  Скачать .md
                </Button>
              </>
            )}
          </div>
          {draft && (
            <div className="rounded-md border p-3 text-xs whitespace-pre-wrap max-h-[500px] overflow-auto bg-muted/30">
              {draft}
            </div>
          )}
          {draft && (
            <div className="text-xs text-muted-foreground">
              Готово — скачайте `.md` или скопируйте текст, затем попросите меня сохранить файл в
              `docs/releases/{targetDate}.md` и запушьте паблиш.
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default NotifyReleaseCard;
