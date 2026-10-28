export const CONCIERGE_MODEL = "openai/gpt-6-astra";
export const CONCIERGE_ENDPOINT = "https://connector-gateway.lovable.dev/udc_openrouter/responses";

export function conciergeRequest(
  gatewayKey: string | undefined,
  connectionKey: string | undefined,
  input: { role: string; content: string }[],
  signal?: AbortSignal,
): RequestInit | null {
  if (!gatewayKey || !connectionKey) return null;
  return {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${gatewayKey}`,
      "X-Connection-Api-Key": connectionKey,
      "HTTP-Referer": "https://goplanvia.com",
      "X-Title": "PlanVIA",
    },
    body: JSON.stringify({
      model: CONCIERGE_MODEL,
      input,
      stream: true,
      store: false,
      reasoning: { effort: "low", summary: "auto" },
      include: ["reasoning.encrypted_content"],
    }),
  };
}