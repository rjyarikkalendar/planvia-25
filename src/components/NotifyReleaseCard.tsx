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
      toast.error("No release notes in docs/releases");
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
      toast.success("Sent to Telegram");
    } catch (e: any) {
      toast.error(`Error: ${e.message || e}`);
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
      toast.success("Release note draft ready");
    } catch (e: any) {
      toast.error(`Generation error: ${e.message || e}`);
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
    toast.success("Copied");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Release notes → Telegram</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Send section */}
        <div className="space-y-3">
          <div className="text-sm font-medium">1. Send the latest release to Telegram</div>
          {latest ? (
            <div className="text-sm text-muted-foreground">
              Latest file: <span className="font-medium text-foreground">{latest.date}</span>
              <div className="mt-1">
                Link:{" "}
                <a
                  className="text-primary hover:underline"
                  href={`https://yourplanvia.com/releases/${latest.date}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  yourplanvia.com/releases/{latest.date}
                </a>
              </div>
              <div className="mt-1">An AI summary will be generated from the release note.</div>
            </div>
          ) : (
            <div className="text-sm text-destructive">No files in docs/releases</div>
          )}
          <Button onClick={send} disabled={loading || !latest}>
            {loading ? "Generating and sending..." : "Send to Telegram"}
          </Button>
          {lastSummary && (
            <div className="rounded-md border p-3 text-sm whitespace-pre-wrap">
              <div className="text-xs text-muted-foreground mb-1">Sent summary:</div>
              {lastSummary}
            </div>
          )}
        </div>

        <div className="h-px bg-border" />

        {/* Generate section */}
        <div className="space-y-3">
          <div className="text-sm font-medium">2. Generate a new release note draft</div>
          <div className="text-xs text-muted-foreground">
            AI uses the latest file ({latest?.date ?? "—"}) as a style reference. Describe below
            what has changed since the last release — short notes, tags, or PR/task links. If
            left blank, AI will generate a template with placeholders.
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-muted-foreground w-24">Release date</label>
            <Input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="max-w-[200px]"
            />
          </div>
          <Textarea
            placeholder="For example:
- added AI release note generator
- linked /about and /support in the footer
- fixed /releases/:date routing"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={8}
          />
          <div className="flex gap-2">
            <Button onClick={generate} disabled={genLoading}>
              {genLoading ? "Generating..." : "Generate draft"}
            </Button>
            {draft && (
              <>
                <Button variant="outline" onClick={copy}>
                  Copy
                </Button>
                <Button variant="outline" onClick={download}>
                  Download .md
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
              Done — download the `.md` or copy the text, then ask me to save it in
              `docs/releases/{targetDate}.md` and publish the site.
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default NotifyReleaseCard;
