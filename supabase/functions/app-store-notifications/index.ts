import { createClient } from "npm:@supabase/supabase-js@2";
import { AppStoreError, applyTransaction, BUNDLE_ID, parseTransaction, verifyAppleJws } from "../_shared/appStore.ts";

// App Store Server Notifications V2. Public endpoint: trust comes only from Apple's JWS signature.
// Only touches source='app_store' rows, so a live Stripe subscription is never cleared.
const res = (status: number, b: unknown = {}) =>
  new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return res(405, { error: "method_not_allowed" });
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  try {
    const body = await req.json().catch(() => null);
    if (typeof body?.signedPayload !== "string") return res(400, { error: "signedPayload_required" });
    const n = await verifyAppleJws(body.signedPayload);
    const type: string = n?.notificationType ?? "";
    const data = n?.data ?? {};
    if (data.bundleId !== BUNDLE_ID) return res(200, { ignored: "bundle" });
    if (data.environment === "Xcode" || typeof data.signedTransactionInfo !== "string") return res(200, { ignored: "no_transaction" });

    const tx = parseTransaction(await verifyAppleJws(data.signedTransactionInfo));

    // Owner: existing row for this subscription, else appAccountToken of a real user.
    const { data: row } = await admin.from("user_subscriptions").select("user_id")
      .eq("apple_original_transaction_id", tx.originalTransactionId).maybeSingle();
    let userId: string | null = row?.user_id ?? null;
    if (!userId && tx.appAccountToken) {
      const { data: p } = await admin.from("profiles").select("id").eq("id", tx.appAccountToken).maybeSingle();
      userId = p?.id ?? null;
    }
    if (!userId) { console.warn("[app-store-notifications] unknown owner", type, tx.originalTransactionId); return res(200, { ignored: "unknown_user" }); }

    let override: string | undefined;
    if (type === "REFUND" || type === "REVOKE") override = "revoked";
    else if (type === "EXPIRED" || type === "GRACE_PERIOD_EXPIRED") override = "expired";
    await applyTransaction(admin, tx, userId, override);
    console.log(`[app-store-notifications] ${type}/${n?.subtype ?? ""} ${tx.originalTransactionId} -> ${override ?? "by-dates"}`);
    return res(200, { ok: true });
  } catch (e) {
    if (e instanceof AppStoreError) {
      console.warn("[app-store-notifications] rejected", e.code);
      return res(e.status >= 500 ? 500 : 400, { error: e.code }); // 5xx makes Apple retry
    }
    console.error("[app-store-notifications]", e);
    return res(500, { error: "internal" });
  }
});
