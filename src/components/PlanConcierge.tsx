import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import ConciergeAvatar from "@/components/ConciergeAvatar";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputTextarea, PromptInputFooter, PromptInputSubmit } from "@/components/ai-elements/prompt-input";
import { ArrowUp, Loader2, Lock, Lightbulb, Backpack, Utensils, Bus, CloudSun, Crown } from "lucide-react";
import { usePlus } from "@/hooks/usePlus";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n";
import { toast } from "sonner";

type Msg = { role: "user" | "assistant"; content: string };

const T = {
  en: { title: "AI-Concierge", sub: "Ask anything about this trip", ph: "E.g. What should I pack for day 2?", login: "Sign in to chat with the concierge", signin: "Sign in", upsell: "You've used your 3 free questions. Get PlanVIA Plus for unlimited concierge.", plus: "Get Plus", err: "Something went wrong. Please try again.", ex: [["Day tips","Give me practical tips for each day of this plan: best time to visit each place, how to get between them, and one local insider tip per day."],["Packing list","Make a packing checklist for this trip, grouped by category, taking into account the destination, season and planned activities."],["Where to eat","Suggest where to eat near the places of each day."],["Getting around","How do I best get between the places of each day?"],["Weather & season","What weather and season should I expect, and what to keep in mind?"]] as [string, string][] },
  ru: { title: "AI-Concierge", sub: "Спросите что угодно об этой поездке", ph: "Например: что взять с собой на 2-й день?", login: "Войдите, чтобы общаться с консьержем", signin: "Войти", upsell: "3 бесплатных вопроса использованы. Оформите PlanVIA Plus для безлимитного консьержа.", plus: "Оформить Plus", err: "Что-то пошло не так. Попробуйте ещё раз.", ex: [["Советы по дням","Дай практичные советы на каждый день этого плана: лучшее время для каждого места, как добираться между ними и один совет от местных на день."],["Чек-лист сборов","Составь чек-лист вещей для этой поездки по категориям с учётом места, сезона и запланированных активностей."],["Где поесть","Подскажи, где поесть рядом с местами каждого дня."],["Как добираться","Как лучше перемещаться между местами каждого дня?"],["Погода и сезон","Какая погода и сезон ожидаются и что учесть?"]] as [string, string][] },
  es: { title: "AI-Concierge", sub: "Pregunta lo que quieras sobre este viaje", ph: "Ej.: ¿Qué llevo para el día 2?", login: "Inicia sesión para hablar con el conserje", signin: "Iniciar sesión", upsell: "Has usado tus 3 preguntas gratis. Hazte PlanVIA Plus para un conserje ilimitado.", plus: "Obtener Plus", err: "Algo salió mal. Inténtalo de nuevo.", ex: [["Consejos por día","Dame consejos prácticos para cada día de este plan: mejor hora para cada lugar, cómo moverse entre ellos y un consejo local por día."],["Lista de equipaje","Haz una lista de equipaje para este viaje por categorías, según el destino, la temporada y las actividades."],["Dónde comer","Sugiere dónde comer cerca de los lugares de cada día."],["Cómo moverse","¿Cómo me muevo mejor entre los lugares de cada día?"],["Clima y temporada","¿Qué clima y temporada esperar y qué tener en cuenta?"]] as [string, string][] },
  de: { title: "AI-Concierge", sub: "Frag alles zu dieser Reise", ph: "Z. B.: Was soll ich für Tag 2 einpacken?", login: "Melde dich an, um mit dem Concierge zu chatten", signin: "Anmelden", upsell: "Deine 3 kostenlosen Fragen sind aufgebraucht. Hol dir PlanVIA Plus für unbegrenzten Concierge.", plus: "Plus holen", err: "Etwas ist schiefgelaufen. Bitte erneut versuchen.", ex: [["Tagestipps","Gib mir praktische Tipps für jeden Tag dieses Plans: beste Besuchszeit pro Ort, wie man dazwischen reist, und einen Insider-Tipp pro Tag."],["Packliste","Erstelle eine Packliste für diese Reise nach Kategorien, passend zu Ziel, Jahreszeit und Aktivitäten."],["Essen in der Nähe","Wo kann man nahe den Orten jedes Tages essen?"],["Unterwegs","Wie komme ich am besten zwischen den Orten jedes Tages?"],["Wetter & Saison","Welches Wetter erwartet mich und worauf sollte ich achten?"]] as [string, string][] },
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
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const notices = {
    en: { unavailable: "The concierge is temporarily unavailable", budget: "The AI service's spending limit or balance has been reached. Please come back later.", review: "Review message" },
    ru: { unavailable: "Консьерж временно недоступен", budget: "Достигнут лимит расходов или исчерпан баланс AI-сервиса. Пожалуйста, вернитесь позже.", review: "К сообщению" },
    es: { unavailable: "El conserje no está disponible temporalmente", budget: "Se ha alcanzado el límite de gasto o agotado el saldo del servicio de IA. Vuelve más tarde.", review: "Revisar mensaje" },
    de: { unavailable: "Der Concierge ist vorübergehend nicht verfügbar", budget: "Das Ausgabenlimit oder Guthaben des KI-Dienstes wurde erreicht. Bitte komm später wieder.", review: "Nachricht prüfen" },
  }[language] ?? { unavailable: "The concierge is temporarily unavailable", budget: "The AI service's spending limit or balance has been reached. Please come back later.", review: "Review message" };
  const notifyError = (description: string, q: string, recover = true) => {
    toast.error(notices.unavailable, {
      id: 'concierge-error', description, duration: 12000,
      ...(recover ? { action: { label: notices.review, onClick: () => { setInput(q); inputRef.current?.focus(); } } } : {}),
    });
  };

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
        else {
          const message = res.status === 402 ? notices.budget : t.err;
          setError(message);
          notifyError(message, q, res.status !== 402);
        }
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
            if (ev.error) { setError(t.err); notifyError(t.err, q); }
          } catch { /* ignore */ }
        }
      }
    } catch {
      setError(t.err);
      setInput(q);
      notifyError(t.err, q);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  sendRef.current = send;

  const labels = {
    en: { thinking: "Finding your next adventure", send: "Send message", down: "Latest message" },
    ru: { thinking: "Продумываю вашу поездку", send: "Отправить сообщение", down: "К последнему сообщению" },
    es: { thinking: "Preparando tu próxima aventura", send: "Enviar mensaje", down: "Último mensaje" },
    de: { thinking: "Plane dein nächstes Abenteuer", send: "Nachricht senden", down: "Letzte Nachricht" },
  }[language] ?? { thinking: "Finding your next adventure", send: "Send message", down: "Latest message" };

  return (
    <section className="mx-auto flex w-full max-w-4xl min-w-0 flex-col">
      <header className="flex items-center gap-3 border-b border-border pb-4">
        <ConciergeAvatar className="h-11 w-11" />
        <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">{t.title}{isPlus && <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary"><Crown className="h-3 w-3" />Plus</span>}</h2>
      </header>
      {userId === null ? (
        <div className="flex min-h-[350px] flex-col items-center justify-center gap-5 text-center">
          <ConciergeAvatar className="h-24 w-24" />
          <p className="text-muted-foreground">{t.login}</p>
          <Button asChild><Link to="/auth">{t.signin}</Link></Button>
        </div>
      ) : (
        <>
          <Conversation className="h-[55vh] min-h-[320px] flex-none" initial="instant" resize="instant">
            <ConversationContent className="gap-7 px-0 py-6 sm:px-3">
              {messages.length === 0 && <div className="flex min-h-[240px] flex-col items-center justify-center gap-4 text-center"><ConciergeAvatar className="h-24 w-24" thinking={userId === undefined} /><h3 className="text-xl font-semibold">{t.sub}</h3></div>}
              {messages.map((m, i) => (
                <Message key={i} from={m.role} className={m.role === "assistant" ? "max-w-full" : "max-w-[85%]"}>
                  {m.role === "assistant" ? <div className="flex min-w-0 items-start gap-3">
                    <ConciergeAvatar className="h-8 w-8" thinking={busy && !m.content} />
                    <MessageContent className="w-full overflow-visible leading-7">
                      {m.content ? <MessageResponse isAnimating={busy && i === messages.length - 1}>{m.content}</MessageResponse> : busy ? <div role="status" className="flex flex-wrap items-center gap-3 py-1"><span className="concierge-thinking text-sm text-muted-foreground">{labels.thinking}</span><span className="concierge-dots flex gap-1" aria-hidden="true"><i /><i /><i /></span></div> : null}
                    </MessageContent>
                  </div> : <MessageContent className="whitespace-pre-wrap break-words">{m.content}</MessageContent>}
                </Message>
              ))}
            </ConversationContent>
            <ConversationScrollButton aria-label={labels.down} />
          </Conversation>
          <div className="space-y-3 bg-background pb-2 pt-3">
            {upsell && <div className="flex flex-wrap items-center gap-3 rounded-lg bg-primary/10 p-3"><Lock className="h-4 w-4 shrink-0 text-primary" /><p className="min-w-0 flex-1 text-sm">{t.upsell}</p><Button asChild size="sm"><Link to="/subscription">{t.plus}</Link></Button></div>}
            <div className="flex flex-wrap gap-1.5">
              {t.ex.map(([label, prompt], i) => { const Icon = [Lightbulb, Backpack, Utensils, Bus, CloudSun][i] ?? Lightbulb; return <Button key={label} variant="ghost" size="sm" disabled={busy || !userId} onClick={() => { setInput(prompt); inputRef.current?.focus(); }} className="h-8 gap-1.5 px-2 text-xs text-muted-foreground"><Icon className="h-3.5 w-3.5 text-primary" />{label}</Button>; })}
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <PromptInput onSubmit={() => send(input)} className="[&>[role=group]]:rounded-2xl [&>[role=group]]:bg-secondary/50 [&>[role=group]]:shadow-sm">
              <PromptInputTextarea ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} placeholder={t.ph} maxLength={2000} disabled={!userId} className="min-h-[60px] px-4 text-base sm:text-sm" />
              <PromptInputFooter className="justify-end">
                <PromptInputSubmit disabled={busy || !input.trim() || !userId} aria-label={labels.send} className="h-9 w-9 rounded-full">{busy ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <ArrowUp className="h-4 w-4" />}</PromptInputSubmit>
              </PromptInputFooter>
            </PromptInput>
          </div>
        </>
      )}
    </section>
  );
}
