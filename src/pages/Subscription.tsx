import MainNav from "@/components/MainNav";
import { Button } from "@/components/ui/button";
import { Check, Sparkles } from "lucide-react";
import { useLanguage } from "@/i18n";
import { toast } from "sonner";

const Subscription = () => {
  const { language } = useLanguage();
  const isRu = language === "ru";
  const isEs = language === "es";
  const isDe = language === "de";

  const t = {
    title: isRu ? "Planvia Plus" : isEs ? "Planvia Plus" : "Planvia Plus",
    subtitle: isRu
      ? "Безлимитное планирование путешествий"
      : isEs ? "Planificación de viajes ilimitada" : isDe ? "Unbegrenzt Reisen planen" : "Unlimited trip planning",
    price: "10€",
    period: isRu ? "за 2 месяца" : isEs ? "por 2 meses" : isDe ? "für 2 Monate" : "for 2 months",
    features: isRu
      ? ["Безлимит планов", "Приоритетная генерация", "Поддержка 24/7"]
      : isEs
      ? ["Planes ilimitados", "Generación prioritaria", "Soporte 24/7"]
      : isDe ? ["Unbegrenzt Reisepläne", "Bevorzugte Erstellung", "Support rund um die Uhr"]
      : ["Unlimited plans", "Priority generation", "24/7 support"],
    cta: isRu ? "Скоро" : isEs ? "Próximamente" : isDe ? "Demnächst" : "Coming soon",
    note: isRu
      ? "Подписки будут доступны после подключения Stripe. Мы свяжемся с вами по email."
      : isEs
      ? "Las suscripciones estarán disponibles después de conectar Stripe."
      : isDe ? "Abonnements sind verfügbar, sobald Stripe verbunden ist."
      : "Subscriptions will be available once Stripe is connected.",
  };

  return (
    <div className="min-h-screen bg-background">
      <MainNav />
      <main className="container mx-auto px-4 py-10 max-w-2xl">
        <div className="bg-card rounded-3xl border border-border shadow-sm p-8 text-center space-y-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10">
            <Sparkles className="h-7 w-7 text-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-foreground">{t.title}</h1>
            <p className="text-muted-foreground mt-1">{t.subtitle}</p>
          </div>
          <div>
            <span className="text-5xl font-bold text-foreground">{t.price}</span>
            <span className="text-muted-foreground ml-2">{t.period}</span>
          </div>
          <ul className="text-left space-y-2 max-w-sm mx-auto">
            {t.features.map((f) => (
              <li key={f} className="flex items-center gap-2 text-foreground">
                <Check className="h-5 w-5 text-primary flex-shrink-0" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
          <Button
            className="w-full max-w-sm"
            onClick={() => toast.info(t.note)}
          >
            {t.cta}
          </Button>
          <p className="text-xs text-muted-foreground">{t.note}</p>
        </div>
      </main>
    </div>
  );
};

export default Subscription;
