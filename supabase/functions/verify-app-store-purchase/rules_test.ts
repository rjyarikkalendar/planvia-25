import { assertEquals, assertRejects, assertThrows } from "jsr:@std/assert@1";
import * as x509 from "npm:@peculiar/x509@1.12.3";
import { assertGrantable, parseTransaction, verifyAppleJws } from "../_shared/appStore.ts";

const USER = "6f1c2b3a-4d5e-6f70-8192-a3b4c5d6e7f8";
const NOW = 1762128010000;
const base = () => ({
  transactionId: "2000000123456789", originalTransactionId: "2000000123456789", bundleId: "planvia.org.Planvia",
  productId: "planvia.plus.yearly", purchaseDate: 1762128000000, expiresDate: 1793664000000, quantity: 1,
  type: "Auto-Renewable Subscription", appAccountToken: USER, inAppOwnershipType: "PURCHASED",
  signedDate: 1762128005000, environment: "Sandbox",
});
const code = (fn: () => unknown) => { try { fn(); return "ok"; } catch (e) { return (e as Error).message; } };

Deno.test("valid yearly sandbox purchase is grantable", () => {
  const tx = parseTransaction(base());
  assertEquals(tx.tier, "yearly");
  assertEquals(code(() => assertGrantable(tx, USER, NOW)), "ok");
});
Deno.test("dev bundle rejected", () => assertEquals(code(() => parseTransaction({ ...base(), bundleId: "planvia.org.Planvia.dev" })), "wrong_bundle"));
Deno.test("unknown product rejected", () => assertEquals(code(() => parseTransaction({ ...base(), productId: "planvia.plus.weekly" })), "wrong_product"));
Deno.test("Xcode environment rejected", () => assertEquals(code(() => parseTransaction({ ...base(), environment: "Xcode" })), "wrong_environment"));
Deno.test("other user's appAccountToken rejected", () =>
  assertEquals(code(() => assertGrantable(parseTransaction(base()), "00000000-0000-0000-0000-000000000000", NOW)), "account_mismatch"));
Deno.test("missing appAccountToken rejected", () => {
  const { appAccountToken: _, ...p } = base();
  assertEquals(code(() => assertGrantable(parseTransaction(p), USER, NOW)), "account_mismatch");
});
Deno.test("expired rejected", () => assertEquals(code(() => assertGrantable(parseTransaction(base()), USER, 1793664000000)), "expired"));
Deno.test("revoked rejected", () =>
  assertEquals(code(() => assertGrantable(parseTransaction({ ...base(), revocationDate: 1762200000000, revocationReason: 0 }), USER, NOW)), "revoked"));
Deno.test("garbage JWS rejected", async () => { await assertRejects(() => verifyAppleJws("a.b.c")); });

Deno.test("JWS signed by a non-Apple chain is rejected", async () => {
  x509.cryptoProvider.set(crypto);
  const alg = { name: "ECDSA", namedCurve: "P-256", hash: "SHA-256" };
  const keys = await crypto.subtle.generateKey(alg, true, ["sign", "verify"]) as CryptoKeyPair;
  const cert = await x509.X509CertificateGenerator.createSelfSigned({
    serialNumber: "01", name: "CN=Fake Apple", notBefore: new Date(2020, 0, 1), notAfter: new Date(2040, 0, 1), signingAlgorithm: alg, keys,
  });
  const der = btoa(String.fromCharCode(...new Uint8Array(cert.rawData)));
  const enc = (o: unknown) => btoa(JSON.stringify(o)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  const h = enc({ alg: "ES256", x5c: [der, der, der] }), p = enc(base());
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.privateKey, new TextEncoder().encode(`${h}.${p}`)));
  const s = btoa(String.fromCharCode(...sig)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  await assertRejects(() => verifyAppleJws(`${h}.${p}.${s}`), Error, "untrusted_root");
});
