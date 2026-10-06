import { useState } from "react";
import { Link } from "react-router-dom";
import { FileDown, WifiOff, Lightbulb, Backpack, Crown, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePlus } from "@/hooks/usePlus";
import { useLanguage } from "@/i18n";
import { toast } from "sonner";

const T = {
  en: { title: "Planvia Plus tools", pdf: "Export PDF", offline: "Save offline", saved: "Saved offline", tips: "Day tips", pack: "Packing list", locked: "Available with Planvia Plus", get: "Get Plus", savedToast: "Plan saved — it opens even without internet on this device.", tipsQ: "Give me practical tips for each day of this plan: best time to visit each place, how to get between them, and one local insider tip per day.", packQ: "Make a packing checklist for this trip, grouped by category, taking into account the destination, season and planned activities." },
  ru: { title: "Инструменты Planvia Plus", pdf: "Скачать PDF", offline: "Сохранить офлайн", saved: "Сохранено офлайн", tips: "Советы по дням", pack: "Чек-лист сборов", locked: "Доступно в Planvia Plus", get: "Оформить Plus", savedToast: "План сохранён — на этом устройстве он откроется и без интернета.", tipsQ: "Дай практичные советы на каждый день этого плана: лучшее время для каждого места, как добираться между ними и один совет от местных на день.", packQ: "Составь чек-лист вещей для этой поездки по категориям с учётом места, сезона и запланированных активностей." },
  es: { title: "Herramientas Planvia Plus", pdf: "Exportar PDF", offline: "Guardar sin conexión", saved: "Guardado sin conexión", tips: "Consejos por día", pack: "Lista de equipaje", locked: "Disponible con Planvia Plus", get: "Obtener Plus", savedToast: "Plan guardado: se abrirá sin internet en este dispositivo.", tipsQ: "Dame consejos prácticos para cada día de este plan: mejor hora para cada lugar, cómo moverse entre ellos y un consejo local por día.", packQ: "Haz una lista de equipaje para este viaje por categorías, según el destino, la temporada y las actividades." },
  de: { title: "Planvia Plus-Tools", pdf: "PDF exportieren", offline: "Offline speichern", saved: "Offline gespeichert", tips: "Tagestipps", pack: "Packliste", locked: "Verfügbar mit Planvia Plus", get: "Plus holen", savedToast: "Plan gespeichert – er öffnet sich auf diesem Gerät auch ohne Internet.", tipsQ: "Gib mir praktische Tipps für jeden Tag dieses Plans: beste Besuchszeit pro Ort, wie man dazwischen reist, und einen Insider-Tipp pro Tag.", packQ: "Erstelle eine Packliste für diese Reise nach Kategorien, passend zu Ziel, Jahreszeit und Aktivitäten." },
};

export default function PlanPlusTools({ planId, plan }: { planId: string; plan: unknown }) {
  const { language } = useLanguage();
  const t = T[language as keyof typeof T] ?? T.en;
  const { loading, isPlus } = usePlus();
  const key = `planvia-offline:${planId}:${language}`;
  const [saved, setSaved] = useState(() => !!localStorage.getItem(key));

  const ask = (q: string) => {
    window.dispatchEvent(new CustomEvent("planvia:concierge-ask", { detail: q }));
    document.getElementById("plan-concierge")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const saveOffline = () => {
    try { localStorage.setItem(key, JSON.stringify(plan)); setSaved(true); toast.success(t.savedToast); }
    catch { toast.error("Storage full"); }
  };

  if (loading) return null;
  const items = [
    { icon: FileDown, label: t.pdf, run: () => window.print() },
    { icon: saved ? Check : WifiOff, label: saved ? t.saved : t.offline, run: saveOffline },
    { icon: Lightbulb, label: t.tips, run: () => ask(t.tipsQ) },
    { icon: Backpack, label: t.pack, run: () => ask(t.packQ) },
  ];

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-6 print:hidden">
      <div className="flex items-center gap-2 mb-3">
        <Crown className="h-5 w-5 text-primary" />
        <h2 className="text-lg font-semibold text-foreground">{t.title}</h2>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {items.map(({ icon: Icon, label, run }) => (
          <Button key={label} variant="outline" className="h-auto py-3 flex-col gap-1.5" disabled={!isPlus} onClick={run}>
            <Icon className="h-5 w-5" />
            <span className="text-xs sm:text-sm whitespace-normal text-center">{label}</span>
          </Button>
        ))}
      </div>
      {!isPlus && (
        <div className="mt-3 flex items-center justify-between gap-3 flex-wrap">
          <p className="text-sm text-muted-foreground">{t.locked}</p>
          <Button asChild size="sm"><Link to="/subscription">{t.get}</Link></Button>
        </div>
      )}
    </section>
  );
}
