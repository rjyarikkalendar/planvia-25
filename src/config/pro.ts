/** PlanVia Pro tiers. Keys must match create-plus-checkout PLANS. */
export type ProTier = "creator" | "agency";
export type BillingPeriod = "monthly" | "quarterly" | "yearly";

export const PRO_PRICES: Record<ProTier, Record<BillingPeriod, number>> = {
  creator: { monthly: 14.99, quarterly: 30, yearly: 90 },
  agency: { monthly: 29.99, quarterly: 60, yearly: 180 },
};

export const PERIOD_MONTHS: Record<BillingPeriod, number> = { monthly: 1, quarterly: 3, yearly: 12 };

/** Share of our partner commission credited to the Pro user. */
export const CASHBACK_SHARE = 0.5;

const FN_BASE = `https://${import.meta.env.VITE_SUPABASE_PROJECT_ID}.supabase.co/functions/v1/track-affiliate-click`;

/** Wraps a partner URL so the click is attributed to a Pro handle (and optional agency client). */
export function trackedPartnerUrl(opts: { handle: string; to: string; partner: string; planId?: string; clientId?: string | null }) {
  const p = new URLSearchParams({ h: opts.handle, to: opts.to, partner: opts.partner });
  if (opts.planId) p.set("plan", opts.planId);
  if (opts.clientId) p.set("c", opts.clientId);
  return `${FN_BASE}?${p}`;
}

export function trackProView(handle: string, planId?: string, clientId?: string | null) {
  const p = new URLSearchParams({ h: handle, kind: "view" });
  if (planId) p.set("plan", planId);
  if (clientId) p.set("c", clientId);
  fetch(`${FN_BASE}?${p}`, { keepalive: true }).catch(() => {});
}

export const proPlanPath = (handle: string, planId: string, clientId?: string) =>
  `/p/${handle}/${planId}${clientId ? `?c=${clientId}` : ""}`;
export const PRO_ENABLED = false;
