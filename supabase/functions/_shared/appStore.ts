// App Store (StoreKit 2) signed-transaction verification and Plus sync.
// Writes only to user_subscriptions (the table public.has_active_subscription reads),
// in a separate source='app_store' row per originalTransactionId, so a Stripe row is never touched.
import * as x509 from "npm:@peculiar/x509@1.12.3";

x509.cryptoProvider.set(crypto);

export const BUNDLE_ID = "planvia.org.Planvia";
export const PRODUCTS: Record<string, string> = {
  "planvia.plus.monthly": "monthly",
  "planvia.plus.quarterly": "quarterly",
  "planvia.plus.yearly": "yearly",
};

// SHA-256 of Apple Root CA - G3 (DER), from https://www.apple.com/certificateauthority/
const APPLE_ROOT_G3_SHA256 = "63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179";
const OID_LEAF = "1.2.840.113635.100.6.11.1";
const OID_INTERMEDIATE = "1.2.840.113635.100.6.2.1";

export class AppStoreError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}

function b64urlDecode(s: string): Uint8Array {
  const b = s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=");
  return Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
}
function b64Decode(s: string): Uint8Array {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
async function sha256Hex(data: Uint8Array): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return [...h].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Verifies the compact JWS against its x5c chain up to the pinned Apple Root CA - G3. Returns the payload only after the signature checks out. */
export async function verifyAppleJws(jws: string, rootSha256 = APPLE_ROOT_G3_SHA256): Promise<any> {
  if (typeof jws !== "string" || jws.length > 20000) throw new AppStoreError("invalid_jws");
  const parts = jws.split(".");
  if (parts.length !== 3) throw new AppStoreError("invalid_jws");
  let header: any;
  try { header = JSON.parse(new TextDecoder().decode(b64urlDecode(parts[0]))); } catch { throw new AppStoreError("invalid_jws"); }
  if (header?.alg !== "ES256" || !Array.isArray(header.x5c) || header.x5c.length !== 3) throw new AppStoreError("invalid_jws_header");

  let leaf: x509.X509Certificate, inter: x509.X509Certificate, root: x509.X509Certificate, rootDer: Uint8Array;
  try {
    rootDer = b64Decode(header.x5c[2]);
    leaf = new x509.X509Certificate(b64Decode(header.x5c[0]));
    inter = new x509.X509Certificate(b64Decode(header.x5c[1]));
    root = new x509.X509Certificate(rootDer);
  } catch { throw new AppStoreError("invalid_certificate"); }

  if ((await sha256Hex(rootDer)) !== rootSha256) throw new AppStoreError("untrusted_root");
  if (!leaf.getExtension(OID_LEAF) || !inter.getExtension(OID_INTERMEDIATE)) throw new AppStoreError("invalid_certificate");

  const now = new Date();
  const okInter = await inter.verify({ publicKey: await root.publicKey.export(), date: now });
  const okLeaf = await leaf.verify({ publicKey: await inter.publicKey.export(), date: now });
  if (!okInter || !okLeaf) throw new AppStoreError("invalid_certificate_chain");

  const key = await crypto.subtle.importKey("spki", leaf.publicKey.rawData, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify(
    { name: "ECDSA", hash: "SHA-256" }, key,
    b64urlDecode(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!ok) throw new AppStoreError("invalid_signature");
  try { return JSON.parse(new TextDecoder().decode(b64urlDecode(parts[1]))); } catch { throw new AppStoreError("invalid_payload"); }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isInt = (v: unknown) => Number.isInteger(v) && (v as number) > 0;

export interface AppleTx {
  transactionId: string; originalTransactionId: string; productId: string; tier: string;
  appAccountToken: string | null; purchaseDate: number; expiresDate: number; signedDate: number;
  environment: string; revocationDate: number | null; isUpgraded: boolean; webOrderLineItemId: string | null;
  raw: any;
}

/** Structural checks on a verified transaction payload (identity, product, environment). */
export function parseTransaction(p: any): AppleTx {
  if (!p || typeof p !== "object") throw new AppStoreError("invalid_payload");
  if (p.bundleId !== BUNDLE_ID) throw new AppStoreError("wrong_bundle");
  const tier = PRODUCTS[p.productId];
  if (!tier) throw new AppStoreError("wrong_product");
  if (p.type !== "Auto-Renewable Subscription") throw new AppStoreError("wrong_type");
  if (p.environment !== "Production" && p.environment !== "Sandbox") throw new AppStoreError("wrong_environment");
  if (p.inAppOwnershipType !== "PURCHASED") throw new AppStoreError("wrong_ownership");
  if (p.quantity !== 1) throw new AppStoreError("wrong_quantity");
  if (typeof p.transactionId !== "string" || !p.transactionId || typeof p.originalTransactionId !== "string" || !p.originalTransactionId) throw new AppStoreError("invalid_payload");
  if (!isInt(p.purchaseDate) || !isInt(p.expiresDate) || !isInt(p.signedDate)) throw new AppStoreError("invalid_dates");
  return {
    transactionId: p.transactionId, originalTransactionId: p.originalTransactionId, productId: p.productId, tier,
    appAccountToken: typeof p.appAccountToken === "string" && UUID_RE.test(p.appAccountToken) ? p.appAccountToken.toLowerCase() : null,
    purchaseDate: p.purchaseDate, expiresDate: p.expiresDate, signedDate: p.signedDate, environment: p.environment,
    revocationDate: isInt(p.revocationDate) ? p.revocationDate : null, isUpgraded: p.isUpgraded === true,
    webOrderLineItemId: typeof p.webOrderLineItemId === "string" ? p.webOrderLineItemId : null, raw: p,
  };
}

/** Extra checks for the in-app confirm call: must belong to the caller and grant Plus right now. */
export function assertGrantable(tx: AppleTx, userId: string, nowMs = Date.now()) {
  if (!tx.appAccountToken || tx.appAccountToken !== userId.toLowerCase()) throw new AppStoreError("account_mismatch", 403);
  if (tx.revocationDate) throw new AppStoreError("revoked");
  if (tx.isUpgraded) throw new AppStoreError("upgraded");
  if (tx.expiresDate <= nowMs) throw new AppStoreError("expired");
}

export function txStatus(tx: AppleTx, nowMs = Date.now()): string {
  if (tx.revocationDate) return "revoked";
  if (tx.isUpgraded) return "upgraded";
  return tx.expiresDate > nowMs ? "active" : "expired";
}

/** Upserts the app_store row for tx.originalTransactionId. Older (by signedDate) info never overwrites newer. */
export async function applyTransaction(admin: any, tx: AppleTx, userId: string, statusOverride?: string) {
  const iso = (ms: number | null) => (ms ? new Date(ms).toISOString() : null);
  await admin.from("app_store_transactions").upsert({
    transaction_id: tx.transactionId, original_transaction_id: tx.originalTransactionId, user_id: userId,
    product_id: tx.productId, environment: tx.environment, web_order_line_item_id: tx.webOrderLineItemId,
    purchase_date: iso(tx.purchaseDate), expires_date: iso(tx.expiresDate), revocation_date: iso(tx.revocationDate), payload: tx.raw,
  }, { onConflict: "transaction_id" });

  const { data: existing, error: selErr } = await admin.from("user_subscriptions")
    .select("id, user_id, apple_signed_date").eq("apple_original_transaction_id", tx.originalTransactionId).maybeSingle();
  if (selErr) throw new AppStoreError("db_error", 500);
  if (existing && existing.user_id !== userId) throw new AppStoreError("account_mismatch", 403);
  if (existing?.apple_signed_date && new Date(existing.apple_signed_date).getTime() > tx.signedDate) return; // stale

  const row = {
    user_id: userId, source: "app_store", status: statusOverride ?? txStatus(tx), plan_tier: tx.tier,
    current_period_start: iso(tx.purchaseDate), current_period_end: iso(tx.expiresDate), cancel_at_period_end: false,
    apple_original_transaction_id: tx.originalTransactionId, apple_transaction_id: tx.transactionId,
    apple_product_id: tx.productId, apple_environment: tx.environment, apple_signed_date: iso(tx.signedDate),
    revoked_at: iso(tx.revocationDate), updated_at: new Date().toISOString(),
  };
  const { error } = existing
    ? await admin.from("user_subscriptions").update(row).eq("id", existing.id)
    : await admin.from("user_subscriptions").insert(row);
  if (error) { console.error("[appStore] write failed", error.message); throw new AppStoreError("db_error", 500); }
}
