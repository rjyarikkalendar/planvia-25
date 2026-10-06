import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { Compass, Send, Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n";

type Msg = { role: "user" | "assistant"; content: string };

const T = {
  en: { title: "AI travel concierge", sub: "Ask anything about this trip", ph: "E.g. What should I pack for day 2?", login: "Sign in to chat with the concierge", signin: "Sign in", upsell: "You've used your 3 free questions. Get Planvia Plus for unlimited concierge.", plus: "Get Plus", err: "Something went wrong. Please try again.", ex: ["Tips for day 1", "Packing checklist", "Where to eat nearby?"] },
  ru: { title: "AI-консьерж", sub: "Спросите что угодно об этой поездке", ph: "Например: что взять с собой на 2-й день?", login: "Войдите, чтобы общаться с консьержем", signin: "Войти", upsell: "3 бесплатных вопроса использованы. Оформите Planvia Plus для безлимитного консьержа.", plus: "Оформить Plus", err: "Что-то пошло не так. Попробуйте ещё раз.", ex: ["Советы на 1-й день", "Что взять с собой", "Где поесть рядом?"] },
  es: { title: "Conserje de viaje IA", sub: "Pregunta lo que quieras sobre este viaje", ph: "Ej.: ¿Qué llevo para el día 2?", login: "Inicia sesión para hablar con el conserje", signin: "Iniciar sesión", upsell: "Has usado tus 3 preguntas gratis. Hazte Planvia Plus para un conserje ilimitado.", plus: "Obtener Plus", err: "Algo salió mal. Inténtalo de nuevo.", ex: ["Consejos para el día 1", "Lista de equipaje", "¿Dónde comer cerca?"] },
  de: { title: "KI-Reiseconcierge", sub: "Frag alles zu dieser Reise", ph: "Z. B.: Was soll ich für Tag 2 einpacken?", login: "Melde dich an, um mit dem Concierge zu chatten", signin: "Anmelden", upsell: "Deine 3 kostenlosen Fragen sind aufgebraucht. Hol dir Planvia Plus für unbegrenzten Concierge.", plus: "Plus holen", err: "Etwas ist schiefgelaufen. Bitte erneut versuchen.", ex: ["Tipps für Tag 1", "Packliste", "Wo kann man in der Nähe essen?"] },
};

export default function PlanConcierge({ planId }: { planId: string }) {
  const { language } = useLanguage();
  const t = T[(language as keyof typeof T)] ?? T.en;
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [upsell, setUpsell] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      const uid = data.user?.id ?? null;
      setUserId(uid);
      if (!uid) return;
      const { data: rows } = await (supabase as any)
        .from("concierge_messages")
        .select("role,content")
        .eq("trip_plan_id", planId)
        .order("created_at", { ascending: true })
        .limit(100);
      if (rows) setMessages(rows);
    });
  }, [planId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [messages]);

  const sendRef = useRef<(q: string) => void>(() => {});
  useEffect(() => {
    const h = (e: Event) => sendRef.current((e as CustomEvent<string>).detail);
    window.addEventListener("planvia:concierge-ask", h);
    return () => window.removeEventListener("planvia:concierge-ask", h);
  }, []);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    setError(null);
    setInput("");
    setBusy(true);
    setMessages((m) => [...m, { role: "user", content: q }, { role: "assistant", content: "" }]);
    try {
      const { data: s } = await supabase.auth.getSession();
      const projectId = import.meta.env.VITE_SUPABASE_PROJECT_ID;
      const res = await fetch(`https://${projectId}.supabase.co/functions/v1/plan-concierge`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${s.session?.access_token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ planId, message: q, language }),
      });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        setMessages((m) => m.slice(0, -2));
        if (body?.error === "upgrade_required") setUpsell(true);
        else setError(typeof body?.error === "string" && res.status !== 500 ? body.error : t.err);
        setInput(q);
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const chunk = buf.slice(0, i).replace(/^data:\s*/, "");
          buf = buf.slice(i + 2);
          try {
            const ev = JSON.parse(chunk);
            if (ev.t) setMessages((m) => { const c = [...m]; c[c.length - 1] = { role: "assistant", content: c[c.length - 1].content + ev.t }; return c; });
            if (ev.error) setError(t.err);
          } catch { /* ignore */ }
        }
      }
    } catch {
      setError(t.err);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  sendRef.current = send;

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-6">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
          <Compass className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-foreground">{t.title}</h2>
          <p className="text-sm text-muted-foreground">{t.sub}</p>
        </div>
      </div>

      {userId === null ? (
        <div className="text-center py-6 space-y-3">
          <p className="text-muted-foreground text-sm">{t.login}</p>
          <Button asChild><Link to="/auth">{t.signin}</Link></Button>
        </div>
      ) : (
        <>
          <div className="max-h-[420px] overflow-y-auto space-y-3 mb-3 pr-1">
            {messages.length === 0 && (
              <div className="flex flex-wrap gap-2">
                {t.ex.map((e) => (
                  <Button key={e} variant="outline" size="sm" onClick={() => send(e)} disabled={busy}>{e}</Button>
                ))}
              </div>
            )}
            {messages.map((m, i) =>
              m.role === "user" ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary text-primary-foreground px-4 py-2 text-sm whitespace-pre-wrap">{m.content}</div>
                </div>
              ) : (
                <div key={i} className="text-sm text-foreground prose prose-sm dark:prose-invert max-w-none">
                  {m.content ? <ReactMarkdown>{m.content}</ReactMarkdown> : <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                </div>
              ),
            )}
            <div ref={endRef} />
          </div>

          {upsell && (
            <div className="mb-3 rounded-xl border border-primary/30 bg-primary/5 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
              <Lock className="h-4 w-4 text-primary shrink-0" />
              <p className="text-sm text-foreground flex-1">{t.upsell}</p>
              <Button asChild size="sm"><Link to="/subscription">{t.plus}</Link></Button>
            </div>
          )}
          {error && <p className="text-sm text-destructive mb-2">{error}</p>}

          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2 items-end">
            <Textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
              placeholder={t.ph}
              rows={1}
              maxLength={2000}
              className="min-h-[44px] resize-none"
            />
            <Button type="submit" size="icon" className="h-11 w-11 shrink-0" disabled={busy || !input.trim()} aria-label="Send">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </form>
        </>
      )}
    </section>
  );
}
