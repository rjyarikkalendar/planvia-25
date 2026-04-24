import * as React from 'npm:react@18.3.1'
import { renderAsync } from 'npm:@react-email/components@0.0.22'
import { sendLovableEmail } from 'npm:@lovable.dev/email-js'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { template as emailVerificationTemplate } from '../_shared/transactional-email-templates/email-verification-code.tsx'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
}

function generateCode(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000
  return n.toString().padStart(6, '0')
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
  const lovableApiKey = Deno.env.get('LOVABLE_API_KEY')!

  try {
    const authHeader = req.headers.get('Authorization') || ''
    const token = authHeader.replace(/^Bearer\s+/i, '')
    if (!token) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    })
    const { data: userData, error: userErr } = await userClient.auth.getUser()
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const user = userData.user
    let language: 'en' | 'ru' | 'es' = 'en'
    try {
      const body = await req.json()
      if (body?.language === 'ru' || body?.language === 'es' || body?.language === 'en') {
        language = body.language
      }
    } catch { /* ignore */ }

    const admin = createClient(supabaseUrl, serviceKey)

    const code = generateCode()
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()

    const { error: updateErr } = await admin
      .from('profiles')
      .update({
        email_verification_code: code,
        email_verification_expires_at: expiresAt,
      })
      .eq('id', user.id)

    if (updateErr) {
      console.error('Failed to store verification code', updateErr)
      return new Response(JSON.stringify({ error: 'Failed to store code' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (!lovableApiKey) {
      console.error('LOVABLE_API_KEY is missing')
      return new Response(JSON.stringify({ error: 'Email service is not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const templateData = { code, language, siteName: 'Planvia' }
    const html = await renderAsync(
      React.createElement(emailVerificationTemplate.component, templateData)
    )
    const text = await renderAsync(
      React.createElement(emailVerificationTemplate.component, templateData),
      { plainText: true }
    )
    const subject =
      typeof emailVerificationTemplate.subject === 'function'
        ? emailVerificationTemplate.subject(templateData)
        : emailVerificationTemplate.subject

    await sendLovableEmail(
      {
        to: user.email ?? '',
        from: 'Planvia <noreply@yourplanvia.com>',
        sender_domain: 'auth.yourplanvia.com',
        subject,
        html,
        text,
        purpose: 'transactional',
        idempotency_key: `email-verify-${user.id}-${code}`,
        unsubscribe_token: `email-verify-${user.id}`,
      },
      { apiKey: lovableApiKey }
    )

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (e) {
    console.error('send-email-verification error', e)
    return new Response(JSON.stringify({ error: 'Internal error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
