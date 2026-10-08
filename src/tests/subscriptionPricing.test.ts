import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { PLUS_PLANS } from "../config/stripe";

// Evaluate the actual server catalog without starting Deno or contacting Stripe.
const source = readFileSync("supabase/functions/create-plus-checkout/index.ts", "utf8");
const catalog = source.match(/const PLANS[^=]*= (\{[\s\S]*?\n\})/);
if (!catalog) throw new Error("Checkout price catalog not found");
const serverPlans = runInNewContext(`(${catalog[1]})`) as Record<string, { amountCents: number; intervalCount: number }>;

describe("Approved Plus subscription prices", () => {
  it.each([
    ["monthly", 1, 4.99, 499],
    ["quarterly", 3, 10.99, 1099],
    ["yearly", 12, 29.99, 2999],
  ] as const)("charges %s at the approved price and interval", (id, months, euros, cents) => {
    expect(PLUS_PLANS.find((p) => p.id === id)?.priceEur).toBe(euros);
    expect(PLUS_PLANS.find((p) => p.id === id)?.months).toBe(months);
    expect(serverPlans[id].amountCents).toBe(cents);
    expect(serverPlans[id].intervalCount).toBe(months);
  });
});