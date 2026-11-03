import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { AppStoreError, applyTransaction, assertGrantable, parseTransaction, verifyAppleJws } from "../_shared/appStore.ts";

// POST { signed_transaction } with the user's JWT. User comes only from the JWT.
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return json({ error: "unauthorized" }, 401);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: u, error: uErr } = await admin.auth.getUser(auth.slice(7));
  if (uErr || !u?.user) return json({ error: "unauthorized" }, 401);
  const userId = u.user.id;

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "invalid_body" }, 400); }
  const jws = body?.signed_transaction;
  if (typeof jws !== "string" || !jws) return json({ error: "signed_transaction_required" }, 400);

  try {
    const tx = parseTransaction(await verifyAppleJws(jws));
    assertGrantable(tx, userId);
    await applyTransaction(admin, tx, userId);
    const { data: active } = await admin.rpc("has_active_subscription", { _user_id: userId });
    return json({ ok: true, active: !!active, product_id: tx.productId, expires_at: new Date(tx.expiresDate).toISOString(), environment: tx.environment });
  } catch (e) {
    if (e instanceof AppStoreError) return json({ error: e.code }, e.status);
    console.error("[verify-app-store-purchase]", e);
    return json({ error: "internal" }, 500);
  }
});
