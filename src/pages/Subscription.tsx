import { useEffect, useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import MainNav from "@/components/MainNav";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, Sparkles, Loader2 } from "lucide-react";
import { useLanguage } from "@/i18n";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PLUS_PLANS, type PlusPlanId } from "@/config/stripe";
import { PRO_PRICES, PRO_ENABLED, type ProTier } from "@/config/pro";

const Subscription = () => {
  const { language } = useLanguage();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState<PlusPlanId | null>(null);
  const [selected, setSelected] = useState<PlusPlanId>("quarterly");
  const initialTier = searchParams.get("tier");
  const [tier, setTier] = useState<"plus" | ProTier>(PRO_ENABLED && (initialTier === "creator" || initialTier === "agency") ? initialTier : "plus");
  const [catalog, setCatalog] = useState<{ plans: Array<{ id: string; price: number; is_default: boolean }>; features: string[] } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`https://nuhiqahpbaqblcraazwn.supabase.co/functions/v1/api-web-subscription?lang=${language}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d) return;
        setCatalog(d);
        const def = d.plans?.find((p: { is_default: boolean }) => p.is_default);
        if (def) setSelected(def.id);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [language]);
  // Server catalog is the source of truth; local config is only an offline fallback.
  const priceOf = (id: PlusPlanId) => (tier === "plus" ? catalog?.plans.find((p) => p.id === id)?.price ?? PLUS_PLANS.find((p) => p.id === id)?.priceEur ?? 0 : PRO_PRICES[tier][id]);
  const L = (en: string, ru: string, es: string, de: string) => (language === "ru" ? ru : language === "es" ? es : language === "de" ? de : en);
  const proFeatures: Record<ProTier, string[]> = {
    creator: [
      L("Everything in Plus", "Всё из Plus", "Todo lo de Plus", "Alles aus Plus"),
      L("Branded public plan pages with your link", "Брендированные страницы планов с вашей ссылкой", "Páginas de planes con tu marca y enlace", "Gebrandete Planseiten mit deinem Link"),
      L("Analytics: views, clicks, purchases", "Аналитика: просмотры, клики, покупки", "Analítica: vistas, clics, compras", "Analysen: Aufrufe, Klicks, Käufe"),
      L("50% of partner commission as cashback", "Кешбэк 50% от партнёрской комиссии", "50% de la comisión como cashback", "50% der Provision als Cashback"),
    ],
    agency: [
      L("Everything in Pro Creator", "Всё из Pro Creator", "Todo lo de Pro Creator", "Alles aus Pro Creator"),
      L("Client list and personal client links", "Список клиентов и личные ссылки", "Lista de clientes y enlaces personales", "Kundenliste und Kunden-Links"),
      L("Plan templates for many clients", "Шаблоны планов для клиентов", "Plantillas de planes", "Planvorlagen für Kunden"),
      L("Cashback from your clients' purchases", "Кешбэк с покупок ваших клиентов", "Cashback por compras de clientes", "Cashback aus Kundenkäufen"),
    ],
  };

  const isRu = language === "ru";
  const isEs = language === "es";
  const isDe = language === "de";

  const t = {
    title: "PlanVIA Plus",
    subtitle: isRu
      ? "Безлимитное планирование путешествий"
      : isEs
      ? "Planificación de viajes ilimitada"
      : isDe
      ? "Unbegrenzt Reisen planen"
      : "Unlimited trip planning",
    features: isRu
      ? ["Безлимит планов", "AI-консьерж без ограничений", "PDF-экспорт и офлайн-доступ", "Приоритетная генерация"]
      : isEs
      ? ["Planes ilimitados", "Concierge IA sin límites", "Exportar PDF y acceso offline", "Generación prioritaria"]
      : isDe
      ? ["Unbegrenzte Reisepläne", "KI-Concierge ohne Limits", "PDF-Export & Offline-Zugriff", "Bevorzugte Erstellung"]
      : ["Unlimited plans", "Unlimited AI concierge", "PDF export & offline access", "Priority generation"],
    perMonth: isRu ? "/мес" : isEs ? "/mes" : isDe ? "/Monat" : "/mo",
    total: isRu ? "всего" : isEs ? "total" : isDe ? "gesamt" : "total",
    save33: isRu ? "Выгода 33%" : isEs ? "Ahorra 33%" : isDe ? "33% sparen" : "Save 33%",
    save50: isRu ? "Выгода 50%" : isEs ? "Ahorra 50%" : isDe ? "50% sparen" : "Save 50%",
    months1: isRu ? "1 месяц" : isEs ? "1 mes" : isDe ? "1 Monat" : "1 month",
    months3: isRu ? "3 месяца" : isEs ? "3 meses" : isDe ? "3 Monate" : "3 months",
    months12: isRu ? "1 год" : isEs ? "1 año" : isDe ? "1 Jahr" : "1 year",
    cta: isRu ? "Оформить подписку Plus" : isEs ? "Suscribirse a Plus" : isDe ? "Plus abonnieren" : "Subscribe to Plus",
    loginFirst: isRu
      ? "Войдите в аккаунт, чтобы оформить Plus"
      : isEs
      ? "Inicia sesión para obtener Plus"
      : isDe
      ? "Melde dich an, um Plus zu erhalten"
      : "Sign in to get Plus",
    success: isRu
      ? "Оплата прошла! Plus активируется в течение минуты."
      : isEs
      ? "¡Pago completado! Plus se activará en un minuto."
      : isDe
      ? "Zahlung erfolgreich! Plus wird in Kürze aktiviert."
      : "Payment successful! Plus will be activated within a minute.",
    cancelled: isRu
      ? "Оплата отменена. Вы можете попробовать снова в любой момент."
      : isEs
      ? "Pago cancelado. Puedes intentarlo de nuevo cuando quieras."
      : isDe
      ? "Zahlung abgebrochen. Du kannst es jederzeit erneut versuchen."
      : "Payment cancelled. You can try again anytime.",
  };

  useEffect(() => {
    const status = searchParams.get("status");
    if (status === "success") {
      toast.success(t.success);
      setSearchParams({}, { replace: true });
    } else if (status === "cancelled") {
      toast.info(t.cancelled);
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const checkout = async () => {
    setLoading(selected);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.info(t.loginFirst);
        navigate("/auth");
        return;
      }
      const planKey = tier === "plus" ? selected : `pro_${tier}_${selected}`;
      const { data, error } = await supabase.functions.invoke("create-plus-checkout", {
        body: { plan: planKey, origin: window.location.origin },
      });
      if (error || !data?.url) throw new Error(data?.error || error?.message || "checkout_failed");
      window.location.href = data.url;
    } catch (e) {
      console.error(e);
      toast.error("Checkout failed. Please try again.");
      setLoading(null);
    }
  };

  const planLabel = (id: PlusPlanId) =>
    id === "monthly" ? t.months1 : id === "quarterly" ? t.months3 : t.months12;
  const badgeLabel = (id: PlusPlanId) => {
    const plan = PLUS_PLANS.find((p) => p.id === id);
    if (!plan || plan.months === 1) return null;
    const savings = Math.round((1 - priceOf(id) / (priceOf("monthly") * plan.months)) * 100);
    return L(`Save ${savings}%`, `Выгода ${savings}%`, `Ahorra ${savings}%`, `${savings}% sparen`);
  };
  const renewalLabel = (id: PlusPlanId) => id === "monthly"
    ? L("Billed every month", "Списание каждый месяц", "Cobro mensual", "Monatliche Abbuchung")
    : id === "quarterly"
    ? L("Billed every 3 months", "Списание каждые 3 месяца", "Cobro cada 3 meses", "Abbuchen alle 3 Monate")
    : L("Billed every year", "Списание каждый год", "Cobro anual", "Jährliche Abbuchung");

  return (
    <div className="min-h-screen bg-background">
      <MainNav />
      <main className="container mx-auto px-4 py-10 max-w-3xl">
        <div className="text-center space-y-3 mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10">
            <Sparkles className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-3xl font-bold text-foreground">{tier === "plus" ? t.title : tier === "creator" ? "PlanVIA Pro Creator" : "PlanVIA Pro Agency"}</h1>
          <p className="text-muted-foreground">{tier === "plus" ? t.subtitle : L("For travel creators and agencies", "Для блогеров и турагентств", "Para creadores y agencias de viajes", "Für Reise-Creator und Reisebüros")}</p>
          <p className="text-sm text-muted-foreground">{L("Recurring subscription · renews automatically until cancelled", "Подписка · автоматическое продление до отмены", "Suscripción · renovación automática hasta su cancelación", "Abonnement · automatische Verlängerung bis zur Kündigung")}</p>
        </div>

        {PRO_ENABLED && <div className="mx-auto mb-6 grid max-w-md grid-cols-3 gap-1 rounded-full border border-border bg-muted p-1" role="tablist">
          {(["plus", "creator", "agency"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tier === k} onClick={() => setTier(k)}
              className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${tier === k ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}>
              {k === "plus" ? "Plus" : k === "creator" ? "Pro Creator" : "Pro Agency"}
            </button>
          ))}
        </div>}

        <div className="grid sm:grid-cols-3 gap-4 mb-8">
          {PLUS_PLANS.map((p) => {
            const badge = badgeLabel(p.id);
            const active = selected === p.id;
            const price = priceOf(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelected(p.id)}
                className={`relative rounded-2xl border p-5 text-left transition-all ${
                  active
                    ? "border-primary bg-primary/5 shadow-md ring-1 ring-primary"
                    : "border-border bg-card hover:border-primary/50"
                }`}
              >
                {badge && (
                  <Badge className="absolute -top-2.5 right-3 text-xs">{badge}</Badge>
                )}
                <div className="text-sm text-muted-foreground">{planLabel(p.id)}</div>
                <div className="mt-1">
                  <span className="text-3xl font-bold text-foreground">{price.toFixed(2)}€</span>
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {(price / p.months).toFixed(2)}€{t.perMonth}
                </div>
                <div className="text-xs text-muted-foreground mt-2">{renewalLabel(p.id)}</div>
              </button>
            );
          })}
        </div>

        <ul className="space-y-2 max-w-sm mx-auto mb-8">
          {(tier === "plus" ? (catalog?.features?.length ? catalog.features : t.features) : proFeatures[tier]).map((f) => (
            <li key={f} className="flex items-center gap-2 text-foreground">
              <Check className="h-5 w-5 text-primary flex-shrink-0" />
              <span>{f}</span>
            </li>
          ))}
        </ul>

        <div className="text-center space-y-3">
          <Button
            size="lg"
            className="px-10"
            disabled={loading !== null}
            onClick={checkout}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            {tier === "plus" ? t.cta : L("Subscribe to Pro", "Оформить подписку Pro", "Suscribirse a Pro", "Pro abonnieren")}
          </Button>
          <p className="text-sm text-muted-foreground">{priceOf(selected).toFixed(2)}€ · {renewalLabel(selected)}</p>
          <nav aria-label={L("Legal documents", "Юридические документы", "Documentos legales", "Rechtliche Dokumente")} className="flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
            <Link className="underline underline-offset-4 hover:text-foreground" to="/legal/terms">{L("Terms of Service", "Условия использования", "Términos de servicio", "Nutzungsbedingungen")}</Link>
            <Link className="underline underline-offset-4 hover:text-foreground" to="/legal/privacy">{L("Privacy Policy", "Конфиденциальность", "Privacidad", "Datenschutz")}</Link>
            <Link className="underline underline-offset-4 hover:text-foreground" to="/legal/refund">{L("Refund Policy", "Возвраты", "Reembolsos", "Rückerstattungen")}</Link>
            <Link className="underline underline-offset-4 hover:text-foreground" to="/legal/cookies">{L("Cookies", "Cookies", "Cookies", "Cookies")}</Link>
            <Link className="underline underline-offset-4 hover:text-foreground" to="/legal/imprint">{L("Company details", "Реквизиты компании", "Datos de la empresa", "Impressum")}</Link>
          </nav>
          {tier !== "plus" && (
            <div><button type="button" onClick={() => navigate("/pro")} className="text-sm text-muted-foreground underline underline-offset-4">{L("Open Pro dashboard", "Открыть кабинет Pro", "Abrir panel Pro", "Pro-Dashboard öffnen")}</button></div>
          )}
        </div>
      </main>
    </div>
  );
};

export default Subscription;
