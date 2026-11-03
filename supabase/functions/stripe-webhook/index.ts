import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'

// Verifies Stripe webhook signature (HMAC-SHA256) and syncs Plus subscriptions.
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

function adminClient() {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )
}

async function upsertSubscription(opts: {
  userId: string
  plan: string
  status: string
  customerId: string | null
  subscriptionId: string | null
  periodStart: string | null
  periodEnd: string | null
  cancelAtPeriodEnd: boolean
}) {
  const admin = adminClient()
  const { data: existing } = await admin
    .from('user_subscriptions')
    .select('id')
    .eq('user_id', opts.userId)
    .eq('source', 'stripe')
    .maybeSingle()

  const row = {
    user_id: opts.userId,
    status: opts.status,
    plan_tier: opts.plan || 'plus',
    stripe_customer_id: opts.customerId,
    stripe_subscription_id: opts.subscriptionId,
    current_period_start: opts.periodStart,
    current_period_end: opts.periodEnd,
    cancel_at_period_end: opts.cancelAtPeriodEnd,
    updated_at: new Date().toISOString(),
  }

  if (existing?.id) {
    await admin.from('user_subscriptions').update(row).eq('id', existing.id)
  } else {
    await admin.from('user_subscriptions').insert(row)
  }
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

  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data?.object
      const userId = session?.metadata?.user_id || session?.client_reference_id
      if (userId && session?.mode === 'subscription' && session?.subscription) {
        await upsertSubscription({
          userId,
          plan: session.metadata?.plan || 'plus',
          status: 'active',
          customerId: session.customer || null,
          subscriptionId: session.subscription,
          periodStart: new Date().toISOString(),
          periodEnd: null, // filled by customer.subscription.updated
          cancelAtPeriodEnd: false,
        })
        console.log(`Plus subscription started for ${userId}`)
      }
    }

    if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.created') {
      const sub = event.data?.object
      const userId = sub?.metadata?.user_id
      if (userId) {
        const active = ['active', 'trialing'].includes(sub.status)
        await upsertSubscription({
          userId,
          plan: sub.metadata?.plan || 'plus',
          status: active ? 'active' : sub.status,
          customerId: sub.customer || null,
          subscriptionId: sub.id,
          periodStart: sub.current_period_start ? new Date(sub.current_period_start * 1000).toISOString() : null,
          periodEnd: sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null,
          cancelAtPeriodEnd: !!sub.cancel_at_period_end,
        })
        console.log(`Subscription ${sub.id} synced: ${sub.status}`)
      }
    }

    if (event.type === 'customer.subscription.deleted') {
      const sub = event.data?.object
      const userId = sub?.metadata?.user_id
      if (userId) {
        await upsertSubscription({
          userId,
          plan: sub.metadata?.plan || 'plus',
          status: 'canceled',
          customerId: sub.customer || null,
          subscriptionId: sub.id,
          periodStart: sub.current_period_start ? new Date(sub.current_period_start * 1000).toISOString() : null,
          periodEnd: sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null,
          cancelAtPeriodEnd: false,
        })
        console.log(`Subscription ${sub.id} canceled for ${userId}`)
      }
    }

    if (event.type === 'invoice.payment_failed') {
      const invoice = event.data?.object
      const subId = invoice?.subscription
      if (subId) {
        const admin = adminClient()
        await admin
          .from('user_subscriptions')
          .update({ status: 'past_due', updated_at: new Date().toISOString() })
          .eq('stripe_subscription_id', subId)
        console.log(`Payment failed for subscription ${subId}`)
      }
    }
  } catch (e) {
    console.error('webhook handler error', e)
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
})
