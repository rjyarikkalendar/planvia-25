import { useEffect, useState } from "react";
import type { TripPlan } from "@/hooks/useTripPlan";

type PlanLocation = { city?: string; country?: string; type?: string } | null | undefined;

/** Resolved IATA codes are cached for the session to avoid repeat lookups. */
const DESTINATION_CACHE = new Map<string, string | null>();

/**
 * Resolves the IATA city code for a trip plan's destination via the partner's
 * public autocomplete endpoint (free, CORS-open, no key). Returns null when
 * the plan has no city location or the lookup fails — the widget then simply
 * renders without a prefilled destination.
 */
export function useFlightDestination(plan: TripPlan | null | undefined): string | null {
  const location = plan?.location as PlanLocation;
  const city = location?.type === "city" ? location?.city?.trim() : "";
  const country = location?.country?.trim() ?? "";
  const cacheKey = city && country ? `${city}|${country}` : city;
  const cached = cacheKey ? DESTINATION_CACHE.get(cacheKey) : undefined;
  const [destination, setDestination] = useState<string | null>(cached ?? null);

  useEffect(() => {
    if (!cacheKey) {
      setDestination(null);
      return;
    }
    const cached = DESTINATION_CACHE.get(cacheKey);
    if (cached !== undefined) {
      setDestination(cached);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 4000);
    const params = new URLSearchParams({ term: city, locale: "en", "types[]": "city" });
    fetch(`https://autocomplete.travelpayouts.com/places2?${params.toString()}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((results) => {
        if (cancelled || !Array.isArray(results)) return;
        const cities = results.filter((r) => r?.type === "city" && r?.code);
        const pool = country ? cities.filter((r) => r.country_code === country) : cities;
        const best = [...(pool.length ? pool : cities)].sort(
          (a, b) => (b.weight ?? 0) - (a.weight ?? 0)
        )[0]?.code;
        DESTINATION_CACHE.set(cacheKey, best ?? null);
        setDestination(best ?? null);
      })
      .catch(() => {
        // Lookup is best-effort: the widget still works without a prefill.
      });
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [cacheKey, city, country]);

  return destination;
}
