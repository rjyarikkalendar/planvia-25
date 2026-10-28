import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { CONCIERGE_ENDPOINT, conciergeRequest } from "./provider.ts";

Deno.test("concierge routes to the owner's OpenRouter connection, preserving model and streaming", () => {
  const input = [{ role: "user", content: "Suggest a walk" }];
  const request = conciergeRequest("fixture-gateway", "fixture-connection", input);
  assertEquals(CONCIERGE_ENDPOINT, "https://connector-gateway.lovable.dev/udc_openrouter/responses");
  assertEquals(request?.method, "POST");
  assertEquals(new Headers(request?.headers).get("X-Connection-Api-Key"), "fixture-connection");
  const body = JSON.parse(String(request?.body));
  assertEquals(body.model, "openai/gpt-6-astra");
  assertEquals(body.input, input);
  assertEquals(body.stream, true);
  assertEquals(body.store, false);
  assertEquals(body.reasoning.effort, "low");
});

Deno.test("missing OpenRouter credentials cannot silently fall back to Lovable AI", () => {
  assertEquals(conciergeRequest("fixture-gateway", undefined, []), null);
  assertEquals(conciergeRequest(undefined, "fixture-connection", []), null);
});