import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle2, XCircle, Clock, ArrowLeft, Home, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import MainNav from "@/components/MainNav";
import { useLanguage } from "@/i18n";

type Variant = "success" | "failure" | "abandoned";

const COPY: Record<
  Variant,
  Record<"en" | "ru" | "es" | "de", { title: string; subtitle: string; hint: string }>
> = {
  success: {
    de: { title: 'Zahlung erfolgreich', subtitle: 'Deine Buchung ist bestätigt. Eine Quittung wurde per E-Mail verschickt.', hint: 'Die Buchungsdetails findest du in deinem Profil.' },
    en: {
      title: "Payment successful",
      subtitle: "Your booking is confirmed. A receipt was sent to your email.",
      hint: "You can find the booking details in your profile.",
    },
    ru: {
      title: "Оплата прошла успешно",
      subtitle: "Бронирование подтверждено. Квитанция отправлена на почту.",
      hint: "Детали брони доступны в вашем профиле.",
    },
    es: {
      title: "Pago exitoso",
      subtitle: "Tu reserva está confirmada. Enviamos el recibo a tu correo.",
      hint: "Los detalles están en tu perfil.",
    },
  },
  failure: {
    de: { title: 'Zahlung fehlgeschlagen', subtitle: 'Deine Zahlung konnte nicht verarbeitet werden. Es wurde nichts abgebucht.', hint: 'Bitte versuche es erneut oder verwende eine andere Zahlungsmethode.' },
    en: {
      title: "Payment failed",
      subtitle: "We could not process your payment. No charge was made.",
      hint: "Please try again or use a different payment method.",
    },
    ru: {
      title: "Оплата не прошла",
      subtitle: "Не удалось обработать платёж. Средства не списаны.",
      hint: "Попробуйте ещё раз или используйте другой способ оплаты.",
    },
    es: {
      title: "Pago fallido",
      subtitle: "No pudimos procesar tu pago. No se realizó ningún cargo.",
      hint: "Inténtalo de nuevo o usa otro método de pago.",
    },
  },
  abandoned: {
    de: { title: 'Zahlung abgebrochen', subtitle: 'Du hast den Bezahlvorgang vor Abschluss verlassen.', hint: 'Deine Reservierung ist vorgemerkt – du kannst jederzeit fortfahren.' },
    en: {
      title: "Payment cancelled",
      subtitle: "You left the checkout before completing the payment.",
      hint: "Your reservation is on hold — you can resume any time.",
    },
    ru: {
      title: "Оплата отменена",
      subtitle: "Вы вышли из оплаты до её завершения.",
      hint: "Ваша бронь сохранена — можно продолжить в любой момент.",
    },
    es: {
      title: "Pago cancelado",
      subtitle: "Saliste del checkout antes de completar el pago.",
      hint: "Tu reserva está en espera — puedes retomarla cuando quieras.",
    },
  },
};

const CONFIG: Record<
  Variant,
  { icon: typeof CheckCircle2; iconColor: string; ring: string }
> = {
  success:   { icon: CheckCircle2, iconColor: "text-emerald-500", ring: "bg-emerald-500/10" },
  failure:   { icon: XCircle,      iconColor: "text-red-500",     ring: "bg-red-500/10" },
  abandoned: { icon: Clock,        iconColor: "text-amber-500",   ring: "bg-amber-500/10" },
};

interface Props {
  variant: Variant;
}

const PaymentResult = ({ variant }: Props) => {
  const [params] = useSearchParams();
  const { language } = useLanguage();
  const lang = (["en", "ru", "es", "de"].includes(language) ? language : "en") as "en" | "ru" | "es" | "de";

  const copy = COPY[variant][lang];
  const { icon: Icon, iconColor, ring } = CONFIG[variant];

  const orderId = params.get("order_id");
  const amount = params.get("amount");
  const currency = params.get("currency") || "USD";
  const provider = params.get("provider");

  const formattedAmount = useMemo(() => {
    if (!amount) return null;
    const n = Number(amount);
    if (!Number.isFinite(n)) return amount;
    try {
      return new Intl.NumberFormat(lang, { style: "currency", currency }).format(n);
    } catch {
      return `${n} ${currency}`;
    }
  }, [amount, currency, lang]);

  return (
    <div className="min-h-screen bg-background">
      <MainNav />

      <div className="container mx-auto px-4 py-16 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="w-full max-w-md bg-card rounded-3xl shadow-lg border border-border p-8 text-center"
        >
          <div className={`w-20 h-20 mx-auto rounded-full flex items-center justify-center mb-6 ${ring}`}>
            <Icon className={`w-10 h-10 ${iconColor}`} strokeWidth={2.2} />
          </div>

          <h1 className="text-2xl font-bold text-foreground mb-2">{copy.title}</h1>
          <p className="text-muted-foreground mb-6">{copy.subtitle}</p>

          {(orderId || formattedAmount || provider) && (
            <div className="bg-muted/50 rounded-2xl p-4 mb-6 text-left space-y-2">
              {orderId && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground flex items-center gap-2">
                    <Receipt className="w-4 h-4" /> {lang === 'de' ? 'Bestellung' : 'Order'}
                  </span>
                  <span className="font-mono text-foreground truncate ml-3">{orderId}</span>
                </div>
              )}
              {formattedAmount && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{lang === 'de' ? 'Betrag' : 'Amount'}</span>
                  <span className="font-semibold text-foreground">{formattedAmount}</span>
                </div>
              )}
              {provider && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{lang === 'de' ? 'Anbieter' : 'Provider'}</span>
                  <span className="text-foreground capitalize">{provider}</span>
                </div>
              )}
            </div>
          )}

          <p className="text-xs text-muted-foreground mb-6">{copy.hint}</p>

          <div className="flex flex-col sm:flex-row gap-3">
            <Button asChild variant="outline" className="flex-1 rounded-xl">
              <Link to="/booking">
                <ArrowLeft className="w-4 h-4 mr-2" />
                {lang === "ru" ? "К бронированию" : lang === "es" ? "A reservas" : lang === 'de' ? 'Zurück zur Buchung' : "Back to booking"}
              </Link>
            </Button>
            <Button asChild className="flex-1 rounded-xl">
              <Link to="/">
                <Home className="w-4 h-4 mr-2" />
                {lang === "ru" ? "На главную" : lang === "es" ? "Inicio" : lang === 'de' ? 'Startseite' : "Home"}
              </Link>
            </Button>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default PaymentResult;
