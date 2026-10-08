// Stripe publishable key — safe to expose in the frontend.
// The secret key lives only in the backend secret store (STRIPE_SECRET_KEY).
export const STRIPE_PUBLISHABLE_KEY =
  "pk_test_51QstbYRWXGPpRpd0HgvEAe3E4yMI4FTrjB8kQuvXwai2VRUtNkCD3jt7Ki5ymXdsWz9dE1RKCWC6aKBCefCLxxak00KnrST1vT";

export const PLUS_PLANS = [
  { id: "monthly", months: 1, priceEur: 4.99, badgeKey: null },
  { id: "quarterly", months: 3, priceEur: 10.99, badgeKey: "plus.badge.save27", preselected: true },
  { id: "yearly", months: 12, priceEur: 29.99, badgeKey: "plus.badge.save50" },
] as const;

export type PlusPlanId = (typeof PLUS_PLANS)[number]["id"];
