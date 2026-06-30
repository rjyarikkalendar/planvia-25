// Edge function: POST /functions/v1/auth-otp
// Body: { action: "send" | "verify", email: string, code?: string }
// Lightweight email-OTP wrapper around Supabase Auth for iOS clients
// that cannot follow a browser confirmation link.
import { serve } from "https://deno.land/std@0.192.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.48.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const { action, email, code } = await req.json();
    if (!action || !email) return json({ success: false, error: "missing_fields" }, 400);

    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
    const supabase = createClient(SUPABASE_URL, ANON);

    if (action === "send") {
      // Sends a 6-digit code to the email via Supabase Auth.
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });
      if (error) return json({ success: false, error: error.message }, 400);
      return json({ success: true });
    }

    if (action === "verify") {
      if (!code) return json({ success: false, error: "missing_code" }, 400);
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: "email",
      });
      if (error) return json({ success: false, error: error.message }, 400);
      return json({ success: true, session: data.session, user: data.user });
    }

    return json({ success: false, error: "unknown_action" }, 400);
  } catch (e: any) {
    return json({ success: false, error: e?.message || "internal_error" }, 500);
  }
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
