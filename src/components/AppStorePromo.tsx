import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { X } from "lucide-react";
import appIcon from "@/assets/app-icon.jpg.asset.json";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n";

export const APP_STORE_URL = "https://apps.apple.com/ru/app/planvia-ai-trips/id6787493098";
const DISMISS_KEY = "planvia_app_promo_dismissed_at";
const IMPRESSION_KEY = "planvia_app_promo_impression";
const COOKIE_KEY = "planvia_cookie_consent_v1";
const DISMISS_DAYS = 14;

type PromoEvent = "impression" | "click" | "dismiss";

const platform = () => {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
};

const track = (event_type: PromoEvent, page_path: string, language: string) => {
  // Fire-and-forget; analytics must never break the page.
  (supabase.from as any)("app_promo_events")
    .insert({ event_type, page_path: page_path.slice(0, 300), platform: platform(), language: language.slice(0, 5) })
    .then(() => {}, () => {});
};

const AppStorePromo = () => {
  const { language } = useLanguage();
  const { pathname } = useLocation();
  const [visible, setVisible] = useState(false);
  const tracked = useRef(false);
  const hiddenRoute = pathname.startsWith("/admin") || pathname.startsWith("/payment");

  useEffect(() => {
    if (hiddenRoute) return;
    const timer = window.setInterval(() => {
      try {
        if (platform() === "android") return;
        const dismissed = Number(localStorage.getItem(DISMISS_KEY) || 0);
        if (dismissed && Date.now() - dismissed < DISMISS_DAYS * 864e5) return;
        if (!localStorage.getItem(COOKIE_KEY)) return; // wait until cookie banner is closed
        setVisible(true);
        window.clearInterval(timer);
      } catch {/* ignore */}
    }, 2500);
    return () => window.clearInterval(timer);
  }, [hiddenRoute]);

  useEffect(() => {
    if (!visible || hiddenRoute || tracked.current) return;
    tracked.current = true;
    try {
      if (sessionStorage.getItem(IMPRESSION_KEY)) return;
      sessionStorage.setItem(IMPRESSION_KEY, "1");
    } catch {/* ignore */}
    track("impression", pathname, language);
  }, [visible, hiddenRoute, pathname, language]);

  if (!visible || hiddenRoute) return null;

  const t = language === "ru"
    ? { title: "PlanVia для iPhone", sub: "Планы всегда под рукой", cta: "Скачать", close: "Закрыть" }
    : language === "es"
    ? { title: "PlanVia para iPhone", sub: "Tus planes siempre contigo", cta: "Descargar", close: "Cerrar" }
    : language === "de"
    ? { title: "PlanVia für iPhone", sub: "Deine Reisen immer dabei", cta: "App laden", close: "Schließen" }
    : { title: "PlanVia for iPhone", sub: "Your trips in your pocket", cta: "Get app", close: "Close" };

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch {/* ignore */}
    track("dismiss", pathname, language);
    setVisible(false);
  };

  return (
    <div className="fixed bottom-4 left-4 right-4 sm:right-auto z-30 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-card/95 backdrop-blur px-3 py-2.5 shadow-lg sm:max-w-xs">
        <img
          src={appIcon.url}
          alt="PlanVia app icon"
          className="h-9 w-9 shrink-0 rounded-xl object-cover"
        />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-semibold text-foreground">{t.title}</p>
          <p className="truncate text-xs text-muted-foreground">{t.sub}</p>
        </div>
        <a
          href={APP_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => track("click", pathname, language)}
          className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90"
        >
          {t.cta}
        </a>
        <button onClick={dismiss} aria-label={t.close} className="shrink-0 rounded-full p-1 text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};

export default AppStorePromo;
