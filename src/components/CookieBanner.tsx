import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n";

const KEY = "planvia_cookie_consent_v1";

const CookieBanner = () => {
  const { language } = useLanguage();
  const isRu = language === "ru";
  const isEs = language === "es";
  const isDe = language === "de";
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY)) setVisible(true);
    } catch {/* ignore */}
  }, []);

  const accept = (value: "all" | "necessary") => {
    try { localStorage.setItem(KEY, value); } catch {/* ignore */}
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-0 inset-x-0 z-40 p-3 sm:p-4">
      <div className="max-w-3xl mx-auto bg-card border border-border shadow-lg rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-3 sm:items-center">
        <p className="text-sm text-foreground flex-1">
          {isRu
            ? "Мы используем cookies для работы сайта и аналитики. "
            : isEs
            ? "Usamos cookies para el funcionamiento y la analítica. "
            : isDe ? "Wir verwenden Cookies für den Betrieb der Website und zur Analyse. " : "We use cookies for site functionality and analytics. "}
          <Link to="/legal/cookies" className="text-primary underline">
            {isRu ? "Подробнее" : isEs ? "Más info" : isDe ? "Mehr erfahren" : "Learn more"}
          </Link>
        </p>
        <div className="flex gap-2">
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
