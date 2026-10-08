import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { PLUS_PLANS } from "../config/stripe";

// Approved Plus prices: the seeded server catalog and the offline fallback must both match.
const seed = readdirSync("supabase/migrations").map((f) => readFileSync(`supabase/migrations/${f}`, "utf8")).find((s) => s.includes("INSERT INTO public.subscription_plans")) ?? "";

describe("Approved Plus subscription prices", () => {
  it.each([
    ["monthly", 1, 4.99, 499],
    ["quarterly", 3, 10.99, 1099],
    ["yearly", 12, 29.99, 2999],
  ] as const)("charges %s at the approved price and interval", (id, months, euros, cents) => {
    expect(PLUS_PLANS.find((p) => p.id === id)?.priceEur).toBe(euros);
    expect(PLUS_PLANS.find((p) => p.id === id)?.months).toBe(months);
    expect(seed).toMatch(new RegExp(`\\('${id}',${months},${cents},`));
  });
});
