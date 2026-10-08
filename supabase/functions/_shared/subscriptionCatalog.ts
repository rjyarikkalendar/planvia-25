// Single source for subscription plans, features and limits (DB-backed).
// Used by api-web-subscription, api-ios-subscription and create-plus-checkout.
import { createClient } from "npm:@supabase/supabase-js@2";

export type Platform = "web" | "ios";
const LANGS = ["en", "ru", "es", "de"];

export const serviceClient = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const pick = (m: Record<string, string> | null, lang: string) => m?.[lang] || m?.en || "";

export async function buildCatalog(platform: Platform, langRaw: string | null, tier = "plus") {
  const lang = LANGS.includes(langRaw ?? "") ? langRaw! : "en";
  const db = serviceClient();
  const [plansRes, featRes, limRes] = await Promise.all([
    db.from("subscription_plans").select("*").eq("tier", tier).eq("is_active", true).order("sort_order"),
    db.from("subscription_features").select("*").eq("tier", tier).eq("is_active", true).contains("platforms", [platform]).order("sort_order"),
    db.from("app_limits").select("key,value"),
  ]);
  if (plansRes.error) throw plansRes.error;
  const plans = plansRes.data ?? [];
  const monthly = plans.find((p) => p.months === 1);

  return {
    tier,
    language: lang,
    platform,
    currency: plans[0]?.currency ?? "eur",
    recurring: true,
    plans: plans.map((p) => {
      const savings = monthly && p.months > 1
        ? Math.round((1 - p.price_cents / (monthly.price_cents * p.months)) * 100)
        : 0;
      const base = {
        id: p.id,
        months: p.months,
        name: pick(p.name, lang),
        is_default: p.is_default,
        savings_percent: savings > 0 ? savings : null,
      };
      // iOS shows Apple's localized StoreKit price; web shows our EUR price.
      return platform === "ios"
        ? { ...base, product_id: p.ios_product_id }
        : { ...base, price_cents: p.price_cents, price: p.price_cents / 100, currency: p.currency, price_per_month: Math.round(p.price_cents / p.months) / 100 };
    }),
    features: (featRes.data ?? []).map((f) => pick(f.text, lang)),
    limits: Object.fromEntries((limRes.data ?? []).map((l) => [l.key, l.value])),
  };
}

export async function getLimit(key: string, fallback: number) {
  const { data } = await serviceClient().from("app_limits").select("value").eq("key", key).maybeSingle();
  return data?.value ?? fallback;
}
