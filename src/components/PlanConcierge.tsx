import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import { Compass, Send, Loader2, Lock, Lightbulb, Backpack, Utensils, Bus, CloudSun, Crown } from "lucide-react";
import { usePlus } from "@/hooks/usePlus";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n";

type Msg = { role: "user" | "assistant"; content: string };

const T = {
  en: { title: "AI-Concierge 😎", sub: "Ask anything about this trip", ph: "E.g. What should I pack for day 2?", login: "Sign in to chat with the concierge", signin: "Sign in", upsell: "You've used your 3 free questions. Get Planvia Plus for unlimited concierge.", plus: "Get Plus", err: "Something went wrong. Please try again.", ex: [["Day tips","Give me practical tips for each day of this plan: best time to visit each place, how to get between them, and one local insider tip per day."],["Packing list","Make a packing checklist for this trip, grouped by category, taking into account the destination, season and planned activities."],["Where to eat","Suggest where to eat near the places of each day."],["Getting around","How do I best get between the places of each day?"],["Weather & season","What weather and season should I expect, and what to keep in mind?"]] as [string, string][] },
  ru: { title: "AI-Concierge 😎", sub: "Спросите что угодно об этой поездке", ph: "Например: что взять с собой на 2-й день?", login: "Войдите, чтобы общаться с консьержем", signin: "Войти", upsell: "3 бесплатных вопроса использованы. Оформите Planvia Plus для безлимитного консьержа.", plus: "Оформить Plus", err: "Что-то пошло не так. Попробуйте ещё раз.", ex: [["Советы по дням","Дай практичные советы на каждый день этого плана: лучшее время для каждого места, как добираться между ними и один совет от местных на день."],["Чек-лист сборов","Составь чек-лист вещей для этой поездки по категориям с учётом места, сезона и запланированных активностей."],["Где поесть","Подскажи, где поесть рядом с местами каждого дня."],["Как добираться","Как лучше перемещаться между местами каждого дня?"],["Погода и сезон","Какая погода и сезон ожидаются и что учесть?"]] as [string, string][] },
  es: { title: "AI-Concierge 😎", sub: "Pregunta lo que quieras sobre este viaje", ph: "Ej.: ¿Qué llevo para el día 2?", login: "Inicia sesión para hablar con el conserje", signin: "Iniciar sesión", upsell: "Has usado tus 3 preguntas gratis. Hazte Planvia Plus para un conserje ilimitado.", plus: "Obtener Plus", err: "Algo salió mal. Inténtalo de nuevo.", ex: [["Consejos por día","Dame consejos prácticos para cada día de este plan: mejor hora para cada lugar, cómo moverse entre ellos y un consejo local por día."],["Lista de equipaje","Haz una lista de equipaje para este viaje por categorías, según el destino, la temporada y las actividades."],["Dónde comer","Sugiere dónde comer cerca de los lugares de cada día."],["Cómo moverse","¿Cómo me muevo mejor entre los lugares de cada día?"],["Clima y temporada","¿Qué clima y temporada esperar y qué tener en cuenta?"]] as [string, string][] },
  de: { title: "AI-Concierge 😎", sub: "Frag alles zu dieser Reise", ph: "Z. B.: Was soll ich für Tag 2 einpacken?", login: "Melde dich an, um mit dem Concierge zu chatten", signin: "Anmelden", upsell: "Deine 3 kostenlosen Fragen sind aufgebraucht. Hol dir Planvia Plus für unbegrenzten Concierge.", plus: "Plus holen", err: "Etwas ist schiefgelaufen. Bitte erneut versuchen.", ex: [["Tagestipps","Gib mir praktische Tipps für jeden Tag dieses Plans: beste Besuchszeit pro Ort, wie man dazwischen reist, und einen Insider-Tipp pro Tag."],["Packliste","Erstelle eine Packliste für diese Reise nach Kategorien, passend zu Ziel, Jahreszeit und Aktivitäten."],["Essen in der Nähe","Wo kann man nahe den Orten jedes Tages essen?"],["Unterwegs","Wie komme ich am besten zwischen den Orten jedes Tages?"],["Wetter & Saison","Welches Wetter erwartet mich und worauf sollte ich achten?"]] as [string, string][] },
};

export default function PlanConcierge({ planId }: { planId: string }) {
  const { language } = useLanguage();
  const t = T[(language as keyof typeof T)] ?? T.en;
  const { isPlus } = usePlus();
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
          <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">{t.title}{isPlus && <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary"><Crown className="h-3 w-3" />Plus</span>}</h2>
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
          <div className="h-[55vh] min-h-[320px] overflow-y-auto space-y-3 mb-3 pr-1">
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
          <div className="flex gap-1.5 overflow-x-auto pb-2 -mx-1 px-1">
            {t.ex.map(([label, prompt], i) => { const Icon = [Lightbulb, Backpack, Utensils, Bus, CloudSun][i] ?? Lightbulb; return (
              <button key={label} type="button" disabled={busy} onClick={() => { setInput(prompt); inputRef.current?.focus(); }}
                className="shrink-0 inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-xs text-foreground hover:bg-accent disabled:opacity-50">
                <Icon className="h-3.5 w-3.5 text-primary" />{label}
              </button>); })}
          </div>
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
