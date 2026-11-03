import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'

// Moves the user's confirmed cashback balance to their Stripe customer credit,
// so it is deducted from the next subscription invoice.
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const auth = req.headers.get('Authorization')
  if (!auth) return json({ error: 'auth_required' }, 401)
  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  })
  const { data: { user } } = await userClient.auth.getUser()
  if (!user) return json({ error: 'auth_required' }, 401)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: rows } = await admin.from('cashback_ledger').select('amount_eur')
    .eq('user_id', user.id).eq('status', 'confirmed')
  const balance = Math.round((rows ?? []).reduce((s, r) => s + Number(r.amount_eur), 0) * 100) / 100
  if (balance < 1) return json({ error: 'balance_too_low', balance }, 400)

  const { data: sub } = await admin.from('user_subscriptions').select('stripe_customer_id')
    .eq('user_id', user.id).eq('source', 'stripe').maybeSingle()
  if (!sub?.stripe_customer_id) return json({ error: 'no_subscription' }, 400)

  const res = await fetch(`https://api.stripe.com/v1/customers/${sub.stripe_customer_id}/balance_transactions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${Deno.env.get('STRIPE_SECRET_KEY')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      amount: String(-Math.round(balance * 100)), currency: 'eur',
      description: 'PlanVia Pro cashback',
    }).toString(),
  })
  const tx = await res.json()
  if (!res.ok) return json({ error: 'stripe_error', detail: tx?.error?.message }, 502)

  await admin.from('cashback_ledger').insert({
    user_id: user.id, amount_eur: -balance, kind: 'spent', status: 'confirmed', stripe_ref: tx.id,
    note: 'Applied to subscription',
  })
  return json({ applied: balance })
})
