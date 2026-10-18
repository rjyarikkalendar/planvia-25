import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n";
import { ANALYTICS_CONSENT_KEY, OPEN_CONSENT_EVENT, saveAnalyticsConsent } from '@/lib/analyticsConsent';

const CookieBanner = () => {
  const { language } = useLanguage();
  const isRu = language === "ru";
  const isEs = language === "es";
  const isDe = language === "de";
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(ANALYTICS_CONSENT_KEY)) setVisible(true);
    } catch {/* ignore */}
    const open = () => setVisible(true);
    window.addEventListener(OPEN_CONSENT_EVENT, open);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, open);
  }, []);

  const accept = (value: "all" | "necessary") => {
    saveAnalyticsConsent(value);
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div data-analytics-ignore role="dialog" aria-label={isRu ? 'Настройки cookies' : isEs ? 'Configuración de cookies' : isDe ? 'Cookie-Einstellungen' : 'Cookie settings'} className="fixed bottom-0 inset-x-0 z-40 p-3 sm:p-4">
      <div className="max-w-3xl mx-auto bg-card border border-border shadow-lg rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-3 sm:items-center">
        <p className="text-sm text-foreground flex-1">
          {isRu
            ? "С вашего согласия Google Analytics измеряет посещения, показы и клики. Необязательная аналитика выключена до согласия. "
            : isEs
            ? "Con tu consentimiento, Google Analytics mide visitas, visualizaciones y clics. La analítica opcional está desactivada hasta que aceptes. "
            : isDe ? "Mit deiner Einwilligung misst Google Analytics Besuche, Ansichten und Klicks. Optionale Analyse bleibt bis dahin deaktiviert. " : "With your consent, Google Analytics measures visits, views and clicks. Optional analytics stays off until you accept. "}
          <Link to="/legal/cookies" className="text-primary underline">
            {isRu ? "Подробнее" : isEs ? "Más info" : isDe ? "Mehr erfahren" : "Learn more"}
          </Link>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => accept("necessary")}>
            {isRu ? "Только необходимые" : isEs ? "Solo necesarias" : isDe ? "Nur notwendige" : "Necessary only"}
          </Button>
          <Button size="sm" onClick={() => accept("all")}>
            {isRu ? "Принять все" : isEs ? "Aceptar todo" : isDe ? "Alle akzeptieren" : "Accept all"}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default CookieBanner;
