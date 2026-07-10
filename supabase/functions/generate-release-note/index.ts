import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const { previousMarkdown, previousDate, targetDate, notes } = await req.json();

    if (!targetDate) throw new Error("targetDate is required (YYYY-MM-DD)");

    const system = `Ты — технический писатель PlanVia. Пишешь релиз-ноуты на русском в markdown, в том же стиле что и предыдущие:
- Заголовок: "# Релиз PlanVia — <дата на русском>"
- Блок цитаты с ссылками на production/custom domain и ссылкой на предыдущий релиз
- Разделы: "🎯 Бизнес-изменения", "🛠 Технические изменения", "🗄 База данных / миграции" (если релевантно), "🐞 Исправления", "📌 Итог"
- Эмодзи в подзаголовках, короткие маркированные списки, жирным выделяй ключевые сущности (таблицы, функции, компоненты)
- Пиши только то, что реально следует из входных заметок пользователя. Не выдумывай фичи.`;

    const user = `Предыдущий релиз (${previousDate ?? "неизвестно"}) для стиля и точки отсчёта:
---
${previousMarkdown ?? "(нет)"}
---

Дата нового релиза: ${targetDate}
Заметки о том, что изменилось с прошлого релиза (черновик пользователя):
---
${notes?.trim() ? notes : "(пусто — сформируй разумный шаблон с плейсхолдерами [опиши…], который пользователь заполнит)"}
---

Верни ТОЛЬКО markdown релиз-ноута, без обёрток и пояснений.`;

    const resp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": LOVABLE_API_KEY,
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });

    if (!resp.ok) {
      const errorBody = await resp.text();
      return new Response(
        JSON.stringify({ error: "AI gateway failed", status: resp.status, details: errorBody }),
        { status: resp.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const data = await resp.json();
    const markdown: string = data?.choices?.[0]?.message?.content?.trim() ?? "";

    return new Response(JSON.stringify({ markdown, filename: `${targetDate}.md` }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
