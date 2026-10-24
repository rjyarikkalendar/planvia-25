import { serve } from "https://deno.land/std@0.192.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const CHAT_ID = -1002273599853;
const THREAD_ID = 3262;
const GATEWAY_URL = "https://connector-gateway.lovable.dev/telegram";
const AI_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    const TELEGRAM_API_KEY = Deno.env.get("TELEGRAM_API_KEY");
    if (!LOVABLE_API_KEY || !TELEGRAM_API_KEY) {
      return new Response(JSON.stringify({ error: "Telegram connector not configured" }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { version, url, markdown, summary: providedSummary } = await req.json();
    if (!version) {
      return new Response(JSON.stringify({ error: "version required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let summary = (providedSummary || "").trim();
    if (!summary) {
      if (!markdown || typeof markdown !== "string") {
        return new Response(JSON.stringify({ error: "markdown or summary required" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const aiRes = await fetch(AI_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: [
            {
              role: "system",
              content:
                "Ты пишешь краткое саммари релиз-ноута для Telegram на русском. 4-8 буллетов, по делу, без воды и заголовков. Используй эмодзи в начале каждого буллета. Максимум 800 символов.",
            },
            { role: "user", content: `Релиз ${version}. Вот содержимое релиз-ноута:\n\n${markdown}` },
          ],
        }),
      });
      const aiBody = await aiRes.text();
      if (aiRes.ok) {
        try {
          summary = JSON.parse(aiBody)?.choices?.[0]?.message?.content?.trim() || "";
        } catch { summary = ""; }
      } else {
        console.error("[notify-release] AI error, using fallback summary", aiRes.status, aiBody);
      }
      if (!summary) {
        // Fallback: take bullet lines straight from the release note
        const bullets = markdown
          .split("\n")
          .map((l) => l.trim())
          .filter((l) => /^[-*]\s+/.test(l))
          .map((l) => "• " + l.replace(/^[-*]\s+/, "").replace(/\*\*|__|`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"))
          .slice(0, 10);
        summary = (bullets.length ? bullets.join("\n") : markdown.replace(/[#*`]/g, "").trim()).slice(0, 1500);
      }
    }

    const text = `🚀 <b>PlanVia Release</b>\n<b>Версия:</b> <code>${escapeHtml(version)}</code>\n\n${escapeHtml(summary)}${
      url ? `\n\n🔗 ${escapeHtml(url)}` : ""
    }`;

    const tgRes = await fetch(`${GATEWAY_URL}/sendMessage`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "X-Connection-Api-Key": TELEGRAM_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        chat_id: CHAT_ID,
        message_thread_id: THREAD_ID,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: false,
      }),
    });

    const body = await tgRes.text();
    if (!tgRes.ok) {
      console.error("[notify-release] Telegram error", tgRes.status, body);
      return new Response(JSON.stringify({ error: "Telegram request failed", status: tgRes.status, details: body }), {
        status: tgRes.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ success: true, summary, telegram: JSON.parse(body) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[notify-release] Error", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
