import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^[+\d][\d\s().-]{5,24}$/;

const jsonResponse = (body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { email, password, fullName, phone } = await req.json().catch(() => ({}));
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const rawPassword = String(password || "");
    const normalizedName = String(fullName || "").trim().replace(/\s+/g, " ");
    const normalizedPhone = String(phone || "").trim();

    if (!emailPattern.test(normalizedEmail) || normalizedEmail.length > 255) {
      return jsonResponse({ success: false, errorCode: "INVALID_EMAIL" });
    }
    if (rawPassword.length < 6 || rawPassword.length > 128) {
      return jsonResponse({ success: false, errorCode: "INVALID_PASSWORD" });
    }
    if (normalizedName.length < 2 || normalizedName.length > 80) {
      return jsonResponse({ success: false, errorCode: "INVALID_NAME" });
    }
    if (normalizedPhone && !phonePattern.test(normalizedPhone)) {
      return jsonResponse({ success: false, errorCode: "INVALID_PHONE" });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data, error } = await supabase.auth.admin.createUser({
      email: normalizedEmail,
      password: rawPassword,
      email_confirm: true,
    });
    if (error) {
      const duplicate = error.message.toLowerCase().includes("already") || error.status === 422;
      return jsonResponse({
        success: false,
        errorCode: duplicate ? "EMAIL_ALREADY_REGISTERED" : "REGISTRATION_FAILED",
      });
    }

    await supabase.from("profiles").upsert({
      id: data.user.id,
      username: normalizedEmail,
      full_name: normalizedName,
      phone: normalizedPhone || null,
      email_verified: false,
    });

    return jsonResponse({ success: true });
  } catch (e: any) {
    return jsonResponse({ success: false, errorCode: "REGISTRATION_FAILED" });
  }
});