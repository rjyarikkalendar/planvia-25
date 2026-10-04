import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n";

const SUPABASE_URL = "https://nuhiqahpbaqblcraazwn.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im51aGlxYWhwYmFxYmxjcmFhenduIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Mzk4OTgxMTMsImV4cCI6MjA1NTQ3NDExM30.iDGhNvIpdWWDP8Q2BbWBHX7siQJ2G6NHj45MLvH1cAA";

const Unsubscribe = () => {
  const [params] = useSearchParams();
  const { language } = useLanguage();
  const isRu = language === "ru";
  const isEs = language === "es";

  const token = params.get("token");
  const [state, setState] = useState<"loading" | "valid" | "invalid" | "already" | "success" | "error">("loading");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!token) { setState("invalid"); return; }
    (async () => {
      try {
        const r = await fetch(`${SUPABASE_URL}/functions/v1/handle-email-unsubscribe?token=${encodeURIComponent(token)}`, {
          headers: { apikey: SUPABASE_ANON_KEY },
        });
        const data = await r.json();
        if (!r.ok) { setState("invalid"); return; }
        if (data.valid === false && data.reason === "already_unsubscribed") { setState("already"); return; }
        if (data.valid === true) { setState("valid"); return; }
        setState("invalid");
      } catch { setState("error"); }
    })();
  }, [token]);

  const confirm = async () => {
    if (!token) return;
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("handle-email-unsubscribe", { body: { token } });
      if (error) throw error;
      if (data?.success) setState("success");
      else if (data?.reason === "already_unsubscribed") setState("already");
      else setState("error");
    } catch { setState("error"); }
    finally { setSubmitting(false); }
  };

  const deCopy: Record<string, string> = {
    Unsubscribe: 'Abmelden', 'Loading...': 'Wird geladen …', 'Invalid or expired link.': 'Ungültiger oder abgelaufener Link.',
    "You're already unsubscribed.": 'Du bist bereits abgemeldet.', 'You have been unsubscribed.': 'Du wurdest erfolgreich abgemeldet.',
    'Something went wrong. Please try again.': 'Etwas ist schiefgelaufen. Bitte versuche es erneut.',
    'Click the button below to confirm your unsubscribe.': 'Klicke unten, um deine Abmeldung zu bestätigen.',
    'Confirm unsubscribe': 'Abmeldung bestätigen',
  };
  const t = (en: string, ru: string, es: string) => isRu ? ru : isEs ? es : language === 'de' ? deCopy[en] || en : en;

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="max-w-md w-full bg-card border border-border rounded-2xl p-8 text-center">
        <h1 className="text-2xl font-bold text-foreground mb-3">
          {t("Unsubscribe", "Отписаться", "Cancelar suscripción")}
        </h1>
        {state === "loading" && <p className="text-muted-foreground">{t("Loading...", "Загрузка...", "Cargando...")}</p>}
        {state === "invalid" && <p className="text-muted-foreground">{t("Invalid or expired link.", "Неверная или просроченная ссылка.", "Enlace inválido o caducado.")}</p>}
        {state === "already" && <p className="text-muted-foreground">{t("You're already unsubscribed.", "Вы уже отписаны.", "Ya estás dado de baja.")}</p>}
        {state === "success" && <p className="text-foreground">{t("You have been unsubscribed.", "Вы успешно отписались.", "Te has dado de baja correctamente.")}</p>}
        {state === "error" && <p className="text-destructive">{t("Something went wrong. Please try again.", "Что-то пошло не так. Попробуйте ещё раз.", "Algo salió mal. Inténtalo de nuevo.")}</p>}
        {state === "valid" && (
          <>
            <p className="text-muted-foreground mb-6">{t("Click the button below to confirm your unsubscribe.", "Нажмите кнопку, чтобы подтвердить отписку.", "Haz clic para confirmar la cancelación.")}</p>
            <Button onClick={confirm} disabled={submitting}>{t("Confirm unsubscribe", "Подтвердить отписку", "Confirmar")}</Button>
          </>
        )}
      </div>
    </div>
  );
};

export default Unsubscribe;
