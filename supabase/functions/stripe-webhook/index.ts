import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'

// Verifies Stripe webhook signature (HMAC-SHA256) and activates Plus.
async function verifySignature(payload: string, header: string, secret: string): Promise<boolean> {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=')))
  const t = parts.t, v1 = parts.v1
  if (!t || !v1) return false
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`))
  const hex = [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return hex === v1
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') {
    return new Response('method_not_allowed', { status: 405, headers: corsHeaders })
  }

  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET')
  const payload = await req.text()

  if (webhookSecret) {
    const sigHeader = req.headers.get('stripe-signature') || ''
    const ok = await verifySignature(payload, sigHeader, webhookSecret)
    if (!ok) {
      return new Response('invalid_signature', { status: 400, headers: corsHeaders })
    }
  }

  let event: any
  try {
    event = JSON.parse(payload)
  } catch {
    return new Response('bad_payload', { status: 400, headers: corsHeaders })
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data?.object
    const userId = session?.metadata?.user_id || session?.client_reference_id
    const months = parseInt(session?.metadata?.months || '0', 10)
    if (userId && months > 0 && session?.payment_status === 'paid') {
      const admin = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      )
      const periodEnd = new Date()
      periodEnd.setMonth(periodEnd.getMonth() + months)

      // Extend existing active subscription if present
      const { data: existing } = await admin
        .from('user_subscriptions')
        .select('id, current_period_end, status')
        .eq('user_id', userId)
        .in('status', ['active', 'trialing'])
        .maybeSingle()

      let base = new Date()
      if (existing?.current_period_end && new Date(existing.current_period_end) > base) {
        base = new Date(existing.current_period_end)
      }
      const end = new Date(base)
      end.setMonth(end.getMonth() + months)

      const row = {
        user_id: userId,
        status: 'active',
        plan_tier: session.metadata.plan || 'plus',
        current_period_start: new Date().toISOString(),
        current_period_end: end.toISOString(),
        cancel_at_period_end: false,
        stripe_customer_id: session.customer || null,
        stripe_subscription_id: session.id,
        updated_at: new Date().toISOString(),
      }

      if (existing?.id) {
        await admin.from('user_subscriptions').update(row).eq('id', existing.id)
      } else {
        await admin.from('user_subscriptions').insert(row)
      }
      console.log(`Plus activated for ${userId} until ${end.toISOString()}`)
    }
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})
