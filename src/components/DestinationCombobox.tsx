import { useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "@/i18n";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Loader2, MapPin, Flag, Search, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export type LocationType = "continent" | "country" | "city";

export interface DestinationLocation {
  type?: LocationType;
  city?: string;
  country?: string;
  continent?: string;
}

interface CityHit {
  type: "city";
  id: number;
  name: string;
  localized_name: string;
  country_code: string;
  country_name: string;
  popularity_rank: number | null;
}

interface CountryHit {
  type: "country";
  code: string;
  name: string;
  localized_name: string;
  continent_code: string;
  popularity_rank: number | null;
}

type Hit = CityHit | CountryHit;

interface AddedDest {
  key: string;
  type: LocationType;
  displayName: string;
  location: DestinationLocation;
}

interface Props {
  selectedDestinations: string[];
  onDestinationChange: (destinations: string[], location?: DestinationLocation) => void;
}

/**
 * Single-field destination picker (Booking-style):
 * - Empty input → top popular cities chips
 * - Type → search across cities + countries (popular only, EN/RU/ES + aliases)
 * - Multiple selections supported (chips below)
 */
export const DestinationCombobox = ({ onDestinationChange }: Props) => {
  const { language } = useLanguage();
  const isRu = language === "ru";

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [cities, setCities] = useState<CityHit[]>([]);
  const [countries, setCountries] = useState<CountryHit[]>([]);
  const [added, setAdded] = useState<AddedDest[]>([]);
  const debounceRef = useRef<number | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // Fetch (initial popular OR search)
  useEffect(() => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    const q = query.trim();
    debounceRef.current = window.setTimeout(async () => {
      setLoading(true);
      const { data, error } = await supabase.functions.invoke("search-destinations", {
        body: { q, lang: language, limit: 8 },
      });
      if (error) {
        console.warn("[combobox] search error", error);
        setCities([]); setCountries([]);
      } else {
        setCities((data?.cities || []) as CityHit[]);
        setCountries((data?.countries || []) as CountryHit[]);
      }
      setLoading(false);
    }, q.length === 0 ? 0 : 250);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [query, language, open]);

  const placeholder = useMemo(() => {
    if (isRu) return "Город или страна — например, Барселона";
    if (language === "es") return "Ciudad o país — p. ej. Barcelona";
    return "City or country — e.g. Barcelona";
  }, [language, isRu]);

  const handleSelect = (hit: Hit) => {
    let next: AddedDest;
    if (hit.type === "city") {
      next = {
        key: `city:${hit.id}`,
        type: "city",
        displayName: `${hit.localized_name}, ${hit.country_name}`,
        location: {
          type: "city",
          city: hit.name, // canonical EN/local for AI
          country: hit.country_code, // country code; AI prompt resolves it
        },
      };
    } else {
      next = {
        key: `country:${hit.code}`,
        type: "country",
        displayName: hit.localized_name,
        location: {
          type: "country",
          country: hit.name,
        },
      };
    }
    if (added.some((d) => d.key === next.key)) {
      setQuery(""); setOpen(false); return;
    }
    const updated = [...added, next];
    setAdded(updated);
    setQuery(""); setOpen(false);
    pushChange(updated);
  };

  const handleRemove = (key: string) => {
    const updated = added.filter((d) => d.key !== key);
    setAdded(updated);
    pushChange(updated);
  };

  const pushChange = (list: AddedDest[]) => {
    const strings = list.map((d) =>
      d.type === "city" ? `${d.location.city}, ${d.location.country}` : d.location.country || "",
    );
    onDestinationChange(strings, list.length > 0 ? list[list.length - 1].location : undefined);
  };

  const showResults = open && (loading || cities.length > 0 || countries.length > 0);

  return (
    <div className="space-y-3">
      <div ref={wrapperRef} className="relative">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            placeholder={placeholder}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => setOpen(true)}
            className="pl-9 pr-9 h-12 text-base"
          />
          {loading && (
            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
          )}
        </div>

        {showResults && (
          <div className="absolute z-50 mt-2 w-full bg-popover border border-border rounded-lg shadow-xl overflow-hidden max-h-96 overflow-y-auto">
            {query.trim().length === 0 && cities.length > 0 && (
              <div className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                {isRu ? "Популярные направления" : language === "es" ? "Destinos populares" : "Popular destinations"}
              </div>
            )}

            {countries.length > 0 && (
              <>
                <div className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                  {isRu ? "Страны" : language === "es" ? "Países" : "Countries"}
                </div>
                {countries.map((c) => (
                  <button
                    key={`country-${c.code}`}
                    type="button"
                    onClick={() => handleSelect(c)}
                    className="w-full text-left px-3 py-2.5 hover:bg-accent flex items-center gap-3 text-sm transition-colors"
                  >
                    <Flag className="h-4 w-4 text-primary shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{c.localized_name}</div>
                      {c.localized_name !== c.name && (
                        <div className="text-xs text-muted-foreground truncate">{c.name}</div>
                      )}
                    </div>
                  </button>
                ))}
              </>
            )}

            {cities.length > 0 && (
              <>
                {countries.length > 0 && (
                  <div className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wider font-semibold text-muted-foreground border-t border-border mt-1">
                    {isRu ? "Города" : language === "es" ? "Ciudades" : "Cities"}
                  </div>
                )}
                {cities.map((c) => (
                  <button
                    key={`city-${c.id}`}
                    type="button"
                    onClick={() => handleSelect(c)}
                    className="w-full text-left px-3 py-2.5 hover:bg-accent flex items-center gap-3 text-sm transition-colors"
                  >
                    <MapPin className="h-4 w-4 text-primary shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{c.localized_name}</div>
                      <div className="text-xs text-muted-foreground truncate">{c.country_name}</div>
                    </div>
                  </button>
                ))}
              </>
            )}

            {!loading && cities.length === 0 && countries.length === 0 && query.trim().length > 0 && (
              <div className="px-3 py-6 text-center text-sm text-muted-foreground">
                {isRu ? "Ничего не найдено" : language === "es" ? "No se encontró nada" : "No results"}
              </div>
            )}
          </div>
        )}
      </div>

      {added.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {added.map((d) => (
            <Badge key={d.key} variant="secondary" className="flex items-center gap-1.5 pl-3 pr-2 py-1.5 text-sm">
              {d.type === "city" ? <MapPin className="h-3 w-3" /> : <Flag className="h-3 w-3" />}
              {d.displayName}
              <button
                type="button"
                onClick={() => handleRemove(d.key)}
                className="ml-1 rounded-full hover:bg-destructive/20 p-0.5"
                aria-label="Remove"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
};
