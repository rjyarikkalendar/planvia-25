import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^[+\d][\d\s().-]{5,24}$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { email, password, fullName, phone } = await req.json().catch(() => ({}));
    const normalizedEmail = String(email || "").trim().toLowerCase();
    const rawPassword = String(password || "");
    const normalizedName = String(fullName || "").trim().replace(/\s+/g, " ");
    const normalizedPhone = String(phone || "").trim();

    if (!emailPattern.test(normalizedEmail) || normalizedEmail.length > 255) {
      return new Response(JSON.stringify({ error: "Invalid email" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (rawPassword.length < 6 || rawPassword.length > 128) {
      return new Response(JSON.stringify({ error: "Password must be 6-128 characters" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (normalizedName.length < 2 || normalizedName.length > 80) {
      return new Response(JSON.stringify({ error: "Name must be 2-80 characters" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (normalizedPhone && !phonePattern.test(normalizedPhone)) {
      return new Response(JSON.stringify({ error: "Invalid phone number" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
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
      return new Response(JSON.stringify({ error: duplicate ? "This email is already registered" : error.message }), {
        status: duplicate ? 409 : 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    await supabase.from("profiles").upsert({
      id: data.user.id,
      username: normalizedEmail,
      full_name: normalizedName,
      phone: normalizedPhone || null,
      email_verified: false,
    });

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e.message || "Registration failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});