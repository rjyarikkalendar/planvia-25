import { useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { X, Loader2, MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export type LocationType = 'continent' | 'country' | 'city';

export interface DestinationLocation {
  type?: LocationType;
  city?: string;
  country?: string;
  continent?: string;
}

interface SelectedDestination {
  type: LocationType;
  continentCode?: string;
  countryCode?: string;
  cityId?: number;
  displayName: string;
  location: DestinationLocation;
}

interface ContinentRow {
  code: string;
  name: string;
  multilingual: Record<string, string> | null;
}
interface CountryRow {
  code: string;
  name: string;
  continent_code: string;
  multilingual: Record<string, string> | null;
}
interface CityRow {
  id: number;
  name: string;
  country_code: string;
  multilingual: Record<string, string> | null;
}

interface Props {
  selectedDestinations: string[];
  onDestinationChange: (destinations: string[], location?: DestinationLocation) => void;
}

const localized = (row: { name: string; multilingual: Record<string, string> | null }, lang: string): string => {
  return row.multilingual?.[lang] || row.multilingual?.en || row.name;
};

export const DynamicDestinationSelector = ({ selectedDestinations: _sd, onDestinationChange }: Props) => {
  const { language } = useLanguage();
  const isRu = language === 'ru';

  const [continents, setContinents] = useState<ContinentRow[]>([]);
  const [countries, setCountries] = useState<CountryRow[]>([]);
  const [loadingContinents, setLoadingContinents] = useState(false);
  const [loadingCountries, setLoadingCountries] = useState(false);

  const [continentCode, setContinentCode] = useState("");
  const [countryCode, setCountryCode] = useState("");

  // City search
  const [cityQuery, setCityQuery] = useState("");
  const [citySuggestions, setCitySuggestions] = useState<CityRow[]>([]);
  const [searchingCities, setSearchingCities] = useState(false);
  const [pickedCity, setPickedCity] = useState<CityRow | null>(null);
  const debounceRef = useRef<number | null>(null);

  const [added, setAdded] = useState<SelectedDestination[]>([]);

  // Load continents on mount
  useEffect(() => {
    setLoadingContinents(true);
    supabase
      .from('geo_continents')
      .select('code, name, multilingual')
      .order('name')
      .then(({ data, error }) => {
        if (error) console.warn(error);
        setContinents((data || []) as ContinentRow[]);
        setLoadingContinents(false);
      });
  }, []);

  // Load countries when continent picked
  useEffect(() => {
    if (!continentCode) {
      setCountries([]);
      setCountryCode("");
      return;
    }
    setLoadingCountries(true);
    supabase
      .from('geo_countries')
      .select('code, name, continent_code, multilingual')
      .eq('continent_code', continentCode)
      .order('name')
      .then(({ data, error }) => {
        if (error) console.warn(error);
        setCountries((data || []) as CountryRow[]);
        setLoadingCountries(false);
      });
    setCountryCode("");
    setCityQuery("");
    setCitySuggestions([]);
    setPickedCity(null);
  }, [continentCode]);

  // Reset city when country changes
  useEffect(() => {
    setCityQuery("");
    setCitySuggestions([]);
    setPickedCity(null);
  }, [countryCode]);

  // Debounced city search (300ms, 5 suggestions)
  useEffect(() => {
    if (!countryCode || cityQuery.trim().length < 2) {
      setCitySuggestions([]);
      return;
    }
    if (pickedCity && pickedCity.name === cityQuery) return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(async () => {
      setSearchingCities(true);
      const q = cityQuery.trim();
      // Match either canonical name or a localized name in multilingual jsonb.
      // We do two ilike conditions OR'd together. Limit 5.
      const { data, error } = await supabase
        .from('geo_cities')
        .select('id, name, country_code, multilingual, population')
        .eq('country_code', countryCode)
        .or(`name.ilike.%${q}%,multilingual->>${language}.ilike.%${q}%`)
        .order('population', { ascending: false, nullsFirst: false })
        .limit(5);
      if (error) console.warn('city search error', error);
      setCitySuggestions((data || []) as CityRow[]);
      setSearchingCities(false);
    }, 300);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [cityQuery, countryCode, language, pickedCity]);

  const continentObj = useMemo(() => continents.find((c) => c.code === continentCode), [continents, continentCode]);
  const countryObj = useMemo(() => countries.find((c) => c.code === countryCode), [countries, countryCode]);

  const handleAdd = () => {
    let next: SelectedDestination | null = null;
    if (pickedCity && countryObj && continentObj) {
      next = {
        type: 'city',
        continentCode: continentObj.code,
        countryCode: countryObj.code,
        cityId: pickedCity.id,
        displayName: `${localized(pickedCity, language)}, ${localized(countryObj, language)}`,
        location: {
          type: 'city',
          city: pickedCity.name, // English / canonical for AI prompt
          country: countryObj.name,
          continent: continentObj.name,
        },
      };
    } else if (countryObj && continentObj) {
      next = {
        type: 'country',
        continentCode: continentObj.code,
        countryCode: countryObj.code,
        displayName: localized(countryObj, language),
        location: {
          type: 'country',
          country: countryObj.name,
          continent: continentObj.name,
        },
      };
    } else if (continentObj) {
      next = {
        type: 'continent',
        continentCode: continentObj.code,
        displayName: localized(continentObj, language),
        location: {
          type: 'continent',
          continent: continentObj.name,
        },
      };
    }
    if (!next) return;

    const isDup = added.some((d) =>
      d.type === next!.type &&
      d.continentCode === next!.continentCode &&
      d.countryCode === next!.countryCode &&
      d.cityId === next!.cityId,
    );
    if (isDup) return;

    const updated = [...added, next];
    setAdded(updated);
    const strings = updated.map((d) => {
      if (d.type === 'city') return `${d.location.city}, ${d.location.country}`;
      if (d.type === 'country') return d.location.country || '';
      return d.location.continent || '';
    });
    onDestinationChange(strings, updated[updated.length - 1].location);

    // Reset selection (keep continent for convenience)
    setCountryCode("");
    setCityQuery("");
    setPickedCity(null);
    setCitySuggestions([]);
  };

  const handleRemove = (idx: number) => {
    const updated = added.filter((_, i) => i !== idx);
    setAdded(updated);
    const strings = updated.map((d) => {
      if (d.type === 'city') return `${d.location.city}, ${d.location.country}`;
      if (d.type === 'country') return d.location.country || '';
      return d.location.continent || '';
    });
    const last = updated.length > 0 ? updated[updated.length - 1].location : undefined;
    onDestinationChange(strings, last);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        {/* Continent */}
        <div className="md:col-span-3">
          <Select value={continentCode} onValueChange={setContinentCode} disabled={loadingContinents}>
            <SelectTrigger>
              <SelectValue placeholder={isRu ? "Континент" : language === 'es' ? "Continente" : language === 'de' ? 'Kontinent' : "Continent"} />
            </SelectTrigger>
            <SelectContent>
              {continents.map((c) => (
                <SelectItem key={c.code} value={c.code}>{localized(c, language)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Country */}
        <div className="md:col-span-3">
          <Select value={countryCode} onValueChange={setCountryCode} disabled={!continentCode || loadingCountries}>
            <SelectTrigger>
              <SelectValue placeholder={
                loadingCountries
                  ? (isRu ? "Загрузка..." : language === 'de' ? 'Wird geladen …' : "Loading...")
                  : (isRu ? "Страна" : language === 'es' ? "País" : language === 'de' ? 'Land' : "Country")
              } />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {countries.map((c) => (
                <SelectItem key={c.code} value={c.code}>{localized(c, language)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* City search with suggestions */}
        <div className="md:col-span-4 relative">
          <div className="relative">
            <Input
              placeholder={
                !countryCode
                  ? (isRu ? "Сначала страна" : language === 'de' ? 'Zuerst Land wählen' : "Pick country first")
                  : (isRu ? "Поиск города..." : language === 'es' ? "Buscar ciudad..." : language === 'de' ? 'Stadt suchen …' : "Search city...")
              }
              value={cityQuery}
              onChange={(e) => {
                setCityQuery(e.target.value);
                setPickedCity(null);
              }}
              disabled={!countryCode}
            />
            {searchingCities && (
              <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
            )}
          </div>
          {!pickedCity && citySuggestions.length > 0 && (
            <div className="absolute z-50 mt-1 w-full bg-popover border border-border rounded-md shadow-lg overflow-hidden">
              {citySuggestions.map((city) => (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => {
                    setPickedCity(city);
                    setCityQuery(localized(city, language));
                    setCitySuggestions([]);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-accent flex items-center gap-2 text-sm"
                >
                  <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>{localized(city, language)}</span>
                  {city.name !== localized(city, language) && (
                    <span className="text-xs text-muted-foreground">({city.name})</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Add button */}
        <div className="md:col-span-2">
          <Button onClick={handleAdd} disabled={!continentCode} className="w-full">
            {isRu ? "Добавить" : language === 'es' ? "Añadir" : language === 'de' ? 'Hinzufügen' : "Add"}
          </Button>
        </div>
      </div>

      {added.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {added.map((d, i) => (
            <Badge key={i} variant="secondary" className="flex items-center gap-1 px-3 py-1">
              {d.displayName}
              <X className="h-3 w-3 cursor-pointer hover:text-destructive" onClick={() => handleRemove(i)} />
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
};
