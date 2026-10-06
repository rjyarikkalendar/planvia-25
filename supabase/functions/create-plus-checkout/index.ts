import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'

// Recurring Stripe subscriptions: interval_count in months.
// The plan key is stored as user_subscriptions.plan_tier; Pro keys start with "pro_".
const PLANS: Record<string, { intervalCount: number; amountCents: number; name: string }> = {
  monthly: { intervalCount: 1, amountCents: 499, name: 'PlanVia Plus — 1 month' },
  quarterly: { intervalCount: 3, amountCents: 1000, name: 'PlanVia Plus — 3 months' },
  yearly: { intervalCount: 12, amountCents: 3000, name: 'PlanVia Plus — 12 months' },
  pro_creator_monthly: { intervalCount: 1, amountCents: 1499, name: 'PlanVia Pro Creator — 1 month' },
  pro_creator_quarterly: { intervalCount: 3, amountCents: 3000, name: 'PlanVia Pro Creator — 3 months' },
  pro_creator_yearly: { intervalCount: 12, amountCents: 9000, name: 'PlanVia Pro Creator — 12 months' },
  pro_agency_monthly: { intervalCount: 1, amountCents: 2999, name: 'PlanVia Pro Agency — 1 month' },
  pro_agency_quarterly: { intervalCount: 3, amountCents: 6000, name: 'PlanVia Pro Agency — 3 months' },
  pro_agency_yearly: { intervalCount: 12, amountCents: 18000, name: 'PlanVia Pro Agency — 12 months' },
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const stripeKey = Deno.env.get('STRIPE_SECRET_KEY')
    if (!stripeKey) throw new Error('Stripe is not configured')

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'auth_required' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    )
    const { data: { user }, error: userErr } = await supabase.auth.getUser()
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: 'auth_required' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const body = await req.json().catch(() => ({}))
    const plan = PLANS[body?.plan]
    if (!plan) {
      return new Response(JSON.stringify({ error: 'invalid_plan' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const origin = body?.origin || req.headers.get('origin') || 'https://yourplanvia.com'

    const params = new URLSearchParams({
      mode: 'subscription',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'eur',
      'line_items[0][price_data][unit_amount]': String(plan.amountCents),
      'line_items[0][price_data][recurring][interval]': 'month',
      'line_items[0][price_data][recurring][interval_count]': String(plan.intervalCount),
      'line_items[0][price_data][product_data][name]': plan.name,
      success_url: `${origin}/plus?status=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/plus?status=cancelled`,
      client_reference_id: user.id,
      'metadata[user_id]': user.id,
      'metadata[plan]': body.plan,
      'subscription_data[metadata][user_id]': user.id,
      'subscription_data[metadata][plan]': body.plan,
    })
    if (user.email) params.set('customer_email', user.email)

    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    })
    const session = await res.json()
    if (!res.ok) {
      console.error('Stripe error', session)
      return new Response(JSON.stringify({ error: 'stripe_error', detail: session?.error?.message }), {
        status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ url: session.url }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (e) {
    console.error(e)
    return new Response(JSON.stringify({ error: 'internal' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
