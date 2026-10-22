import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useLanguage } from "@/i18n";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, MapPin, Flag, Search, X, Map as MapIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import type { MapCity } from "@/components/PlannerDestinationMap";

const PlannerDestinationMap = lazy(() => import('@/components/PlannerDestinationMap').then(module => ({ default: module.PlannerDestinationMap })));

export type LocationType = "continent" | "country" | "city";
export interface DestinationLocation { type?: LocationType; city?: string; country?: string; continent?: string; }
interface CityHit { type: "city"; id: number; name: string; localized_name: string; country_code: string; country_name: string; }
interface CountryHit { type: "country"; code: string; name: string; localized_name: string; }
type Hit = CityHit | CountryHit;
interface AddedDest { key: string; displayName: string; location: DestinationLocation; value: string; }
interface Props { selectedDestinations: string[]; onDestinationChange: (destinations: string[], location?: DestinationLocation) => void; }

export const DestinationCombobox = ({ onDestinationChange }: Props) => {
  const { language } = useLanguage();
  const deLabels: Record<string, string> = {
    "Find a destination": "Reiseziel finden", "City or country — e.g. Barcelona": "Stadt oder Land – z. B. Barcelona",
    "Could not load results. Try again.": "Ergebnisse konnten nicht geladen werden. Bitte erneut versuchen.",
    "Popular destinations": "Beliebte Reiseziele", Country: "Land", "No results": "Keine Ergebnisse",
    "No popular destinations": "Keine beliebten Reiseziele", "Hide map": "Karte ausblenden",
    "Choose on map": "Auf der Karte auswählen", Remove: "Entfernen",
  };
  const label = (ru: string, es: string, en: string) => language === "ru" ? ru : language === "es" ? es : language === "de" ? (deLabels[en] ?? (en.startsWith('Remove ') ? `Entfernen: ${en.slice(7)}` : en)) : en;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [cities, setCities] = useState<CityHit[]>([]);
  const [countries, setCountries] = useState<CountryHit[]>([]);
  const [added, setAdded] = useState<AddedDest[]>([]);
  const [showMap, setShowMap] = useState(false);
  const [active, setActive] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const request = useRef(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const outside = (e: MouseEvent) => { if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, []);

  useEffect(() => {
    if (!open) return;
    const sequence = ++request.current;
    setLoading(true); setFailed(false); setActive(-1);
    const timer = window.setTimeout(async () => {
      const { data, error } = await supabase.functions.invoke("search-destinations", { body: { q: query.trim(), lang: language === 'de' ? 'en' : language, limit: 12 } });
      if (request.current !== sequence) return;
      setLoading(false); setFailed(!!error);
      setCities(error ? [] : (data?.cities || []) as CityHit[]);
      setCountries(error ? [] : (data?.countries || []) as CountryHit[]);
    }, query.trim() ? 280 : 0);
    return () => { window.clearTimeout(timer); request.current++; };
  }, [query, language, open]);

  const publish = (list: AddedDest[]) => onDestinationChange(list.map(d => d.value), list.at(-1)?.location);
  const add = (item: AddedDest) => {
    if (!added.some(d => d.key === item.key)) {
      const next = [...added, item]; setAdded(next); publish(next);
    }
    setQuery(""); setOpen(false); setActive(-1);
  };
  const select = (hit: Hit) => {
    if (hit.type === "city") add({ key: `city:${hit.id}`, displayName: `${hit.localized_name}, ${hit.country_name}`, location: { type: "city", city: hit.name, country: hit.country_code }, value: `${hit.name}, ${hit.country_code}` });
    else add({ key: `country:${hit.code}`, displayName: hit.localized_name, location: { type: "country", country: hit.name }, value: hit.name });
  };
  const pickMapCity = useCallback((city: MapCity) => {
    setAdded(previous => {
      const nextItem: AddedDest = { key: `city:${city.id}`, displayName: `${city.localized_name}, ${city.country_name}`, location: { type: "city", city: city.name, country: city.country_code }, value: `${city.name}, ${city.country_code}` };
      if (previous.some(d => d.key === nextItem.key)) return previous;
      const next = [...previous, nextItem]; onDestinationChange(next.map(d => d.value), nextItem.location); return next;
    });
  }, [onDestinationChange]);
  const remove = (key: string) => { const next = added.filter(d => d.key !== key); setAdded(next); publish(next); };
  const results: Hit[] = [...countries, ...cities];

  return <div className="space-y-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div ref={wrapperRef} className="relative min-w-0 flex-1">
        <label htmlFor="planner-destination-search" className="mb-2 block text-sm font-semibold text-foreground">{label("Найти направление", "Buscar destino", "Find a destination")}</label>
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground pointer-events-none" />
          <Input id="planner-destination-search" ref={input} role="combobox" aria-expanded={open} aria-controls="planner-destination-results" aria-autocomplete="list" autoComplete="off"
            placeholder={label("Город или страна — например, Барселона", "Ciudad o país — p. ej. Barcelona", "City or country — e.g. Barcelona")}
            value={query} onChange={e => { setQuery(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
            onKeyDown={e => {
              if (e.key === "Escape") setOpen(false);
              if (e.key === "ArrowDown" && results.length) { e.preventDefault(); setOpen(true); setActive(i => Math.min(i + 1, results.length - 1)); }
              if (e.key === "ArrowUp" && results.length) { e.preventDefault(); setActive(i => Math.max(i - 1, 0)); }
              if (e.key === "Enter" && open && active >= 0 && results[active]) { e.preventDefault(); select(results[active]); }
            }}
            className="h-14 pl-12 pr-10 bg-background text-base border-border focus-visible:ring-primary" />
          {loading && <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />}
        </div>
        {open && <div id="planner-destination-results" role="listbox" className="absolute z-50 mt-2 max-h-72 w-full overflow-y-auto rounded-md border border-border bg-popover shadow-lg">
          {failed ? <div className="p-4 text-sm text-destructive">{label("Не удалось загрузить. Попробуйте ещё раз.", "No se pudo cargar. Inténtalo de nuevo.", "Could not load results. Try again.")}</div>
            : results.length ? <>
              {!query.trim() && <p className="px-4 pt-3 text-xs font-semibold text-muted-foreground">{label("Популярные направления", "Destinos populares", "Popular destinations")}</p>}
              {results.map((hit, i) => <button type="button" role="option" aria-selected={active === i} key={hit.type === "city" ? `city-${hit.id}` : `country-${hit.code}`} onMouseEnter={() => setActive(i)} onClick={() => select(hit)}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-accent ${active === i ? "bg-accent" : ""}`}>
                {hit.type === "city" ? <MapPin className="h-4 w-4 shrink-0 text-primary" /> : <Flag className="h-4 w-4 shrink-0 text-primary" />}
                <span className="min-w-0"><span className="block truncate font-medium">{hit.localized_name}</span><span className="block truncate text-xs text-muted-foreground">{hit.type === "city" ? hit.country_name : hit.name !== hit.localized_name ? hit.name : label("Страна", "País", "Country")}</span></span>
                {added.some(d => d.key === (hit.type === "city" ? `city:${hit.id}` : `country:${hit.code}`)) && <span className="ml-auto text-xs text-muted-foreground">✓</span>}
              </button>)}
            </> : !loading && <div className="p-4 text-sm text-muted-foreground">{query.trim() ? label("Ничего не найдено", "Sin resultados", "No results") : label("Нет популярных направлений", "Sin destinos populares", "No popular destinations")}</div>}
        </div>}
      </div>
      <Button type="button" variant={showMap ? "default" : "outline"} onClick={() => { setShowMap(v => !v); setOpen(false); }} aria-expanded={showMap} className="h-14 gap-2 px-6 shrink-0">
        <MapIcon className="h-5 w-5" />{showMap ? label("Скрыть карту", "Ocultar mapa", "Hide map") : label("Выбрать на карте", "Elegir en el mapa", "Choose on map")}
      </Button>
    </div>
    {added.length > 0 && <div className="flex flex-wrap gap-2" aria-live="polite">{added.map(d => <Badge key={d.key} variant="secondary" className="flex max-w-full items-center gap-1.5 px-3 py-2 text-sm font-medium"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{d.displayName}</span><Button type="button" size="icon" variant="ghost" className="ml-1 h-6 w-6 shrink-0" onClick={() => remove(d.key)} aria-label={label(`Удалить ${d.displayName}`, `Quitar ${d.displayName}`, `Remove ${d.displayName}`)}><X className="h-3.5 w-3.5" /></Button></Badge>)}</div>}
    {showMap && <div className="overflow-hidden rounded-md border border-border"><Suspense fallback={<div className="h-[360px] flex items-center justify-center bg-muted" role="status" aria-label="Loading"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}><PlannerDestinationMap onPick={pickMapCity} selectedIds={added.filter(d => d.key.startsWith("city:")).map(d => Number(d.key.split(":")[1]))} /></Suspense></div>}
  </div>;
};
