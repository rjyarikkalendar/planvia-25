import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";

const MODEL = "openai/gpt-6-astra";
const GATEWAY = "https://ai.gateway.lovable.dev/v1/responses";
const FREE_TRIAL_QUESTIONS = 3;

const Body = z.object({
  planId: z.string().uuid(),
  message: z.string().trim().min(1).max(2000),
  language: z.enum(["en", "ru", "es", "de"]).default("en"),
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const LANG: Record<string, string> = { en: "English", ru: "Russian", es: "Spanish", de: "German" };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const token = req.headers.get("Authorization")?.replace("Bearer ", "");
  if (!token) return json({ error: "auth_required" }, 401);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  const user = userData?.user;
  if (userErr || !user) return json({ error: "auth_required" }, 401);

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const { planId, message, language } = parsed.data;

  // Plus / admin check, otherwise limited trial
  const [{ data: isPlus }, { data: isAdmin }] = await Promise.all([
    admin.rpc("has_active_subscription", { _user_id: user.id }),
    admin.rpc("has_role", { _user_id: user.id, _role: "admin" }),
  ]);
  const unlimited = !!isPlus || !!isAdmin;
  if (!unlimited) {
    const { count } = await admin
      .from("concierge_messages")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("role", "user");
    const { data: lim } = await admin.from("app_limits").select("value").eq("key", "concierge_free_questions").maybeSingle();
    const freeLimit = lim?.value ?? FREE_TRIAL_QUESTIONS;
    if ((count ?? 0) >= freeLimit) {
      return json({ error: "upgrade_required", used: count, limit: freeLimit }, 403);
    }
  }

  // Plan context
  const { data: plan } = await admin
    .from("trip_plans")
    .select("id,name,description,access,user_id")
    .eq("id", planId)
    .maybeSingle();
  if (!plan) return json({ error: "plan_not_found" }, 404);
  if (plan.access === "PERSON" && plan.user_id && plan.user_id !== user.id && !isAdmin) {
    return json({ error: "forbidden" }, 403);
  }
  const { data: places } = await admin
    .from("trip_plan_places")
    .select("day_number,order_number,place:places(name,address,rating,types)")
    .eq("trip_plan_id", planId)
    .order("day_number")
    .order("order_number");

  const days = new Map<number, string[]>();
  for (const r of (places ?? []) as any[]) {
    const p = r.place;
    if (!p) continue;
    const line = `${p.name}${p.address ? ` (${p.address})` : ""}${p.rating ? `, rating ${p.rating}` : ""}`;
    days.set(r.day_number, [...(days.get(r.day_number) ?? []), line]);
  }
  const itinerary = [...days.entries()].map(([d, ls]) => `Day ${d}:\n- ${ls.join("\n- ")}`).join("\n\n");

  const { data: history } = await admin
    .from("concierge_messages")
    .select("role,content")
    .eq("user_id", user.id)
    .eq("trip_plan_id", planId)
    .order("created_at", { ascending: false })
    .limit(20);

  const { error: insErr } = await admin
    .from("concierge_messages")
    .insert({ user_id: user.id, trip_plan_id: planId, role: "user", content: message });
  if (insErr) {
    console.error("save user message failed", insErr);
    return json({ error: "save_failed" }, 500);
  }

  const system = `You are Planvia's friendly travel concierge. Answer in ${LANG[language]}. Be concise and practical (under 250 words unless asked for detail). Use markdown lists when helpful. Base answers on this trip plan; if asked about places not in the plan, suggest them as options. Do not invent exact prices or opening hours — say they should be checked.\n\nTrip: ${plan.name}\n${plan.description ?? ""}\n\n${itinerary || "(no places yet)"}`;

  const input = [
    { role: "system", content: system },
    ...((history ?? []).reverse() as { role: string; content: string }[]),
    { role: "user", content: message },
  ];

  const apiKey = Deno.env.get("LOVABLE_API_KEY");
  if (!apiKey) return json({ error: "ai_not_configured" }, 500);

  let upstream: Response;
  try {
    upstream = await fetch(GATEWAY, {
      method: "POST",
      signal: req.signal,
      headers: { "Content-Type": "application/json", "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({
        model: MODEL,
        input,
        stream: true,
        store: false,
        reasoning: { effort: "low", summary: "auto" },
        include: ["reasoning.encrypted_content"],
      }),
    });
  } catch (e) {
    if (req.signal.aborted) return new Response(null, { status: 499, headers: corsHeaders });
    throw e;
  }

  if (!upstream.ok || !upstream.body) {
    const text = await upstream.text().catch(() => "");
    console.error("gateway error", upstream.status, text.slice(0, 500));
    let msg = "ai_error";
    try { msg = JSON.parse(text)?.error?.message ?? JSON.parse(text)?.message ?? msg; } catch { /* ignore */ }
    return json({ error: msg, status: upstream.status }, upstream.status === 402 || upstream.status === 429 || upstream.status === 403 ? upstream.status : 502);
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let full = "";

  const stream = new ReadableStream({
    async start(controller) {
      const reader = upstream.body!.getReader();
      let buf = "";
      const send = (obj: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          let idx;
          while ((idx = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, idx).trim();
            buf = buf.slice(idx + 1);
            if (!line.startsWith("data:")) continue;
            const data = line.slice(5).trim();
            if (!data || data === "[DONE]") continue;
            try {
              const ev = JSON.parse(data);
              if (ev.type === "response.output_text.delta" && ev.delta) {
                full += ev.delta;
                send({ t: ev.delta });
              } else if (ev.type === "response.failed" || ev.type === "error") {
                send({ error: ev.response?.error?.message ?? ev.message ?? "ai_error" });
              }
            } catch { /* partial line */ }
          }
        }
        if (!full.trim()) send({ error: "empty_response" });
        else {
          const { error } = await admin
            .from("concierge_messages")
            .insert({ user_id: user.id, trip_plan_id: planId, role: "assistant", content: full });
          if (error) console.error("save assistant failed", error);
        }
        send({ done: true });
        controller.close();
      } catch (e) {
        console.error("stream error", e);
        controller.error(e);
      }
    },
  });

  return new Response(stream, { headers: { ...corsHeaders, "Content-Type": "text/event-stream" } });
});
