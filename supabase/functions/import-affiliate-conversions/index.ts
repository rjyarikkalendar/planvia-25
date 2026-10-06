import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'

// Imports partner actions (Travelpayouts) and credits Pro users 50% of our commission.
// Called by cron with ADMIN_TASK_TOKEN. Requires TRAVELPAYOUTS_API_TOKEN.
const CASHBACK_SHARE = 0.5
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const token = req.headers.get('x-admin-token')
  if (!token || token !== Deno.env.get('ADMIN_TASK_TOKEN')) return json({ error: 'forbidden' }, 403)

  const tpToken = Deno.env.get('TRAVELPAYOUTS_API_TOKEN')
  if (!tpToken) return json({ error: 'travelpayouts_not_configured' }, 503)

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const since = new Date(Date.now() - 45 * 86400_000).toISOString().slice(0, 10)
  const res = await fetch(`https://api.travelpayouts.com/statistics/v1/get_actions?date_from=${since}&limit=1000`, {
    headers: { 'X-Access-Token': tpToken },
  })
  if (!res.ok) return json({ error: 'partner_api', status: res.status, detail: await res.text() }, 502)
  const body = await res.json()
  const actions: any[] = body?.actions ?? body?.data ?? []

  const { data: profiles } = await admin.from('pro_profiles').select('user_id, handle')
  const byHandle = new Map((profiles ?? []).map((p) => [p.handle, p.user_id]))
  let imported = 0

  for (const a of actions) {
    const subId: string = String(a.sub_id ?? '')
    const handle = subId.split('_')[0]
    const ownerId = byHandle.get(handle)
    if (!ownerId) continue
    const state = String(a.state ?? a.status ?? '').toLowerCase()
    const status = ['paid', 'confirmed', 'processed'].includes(state) ? 'confirmed'
      : ['cancelled', 'canceled', 'declined'].includes(state) ? 'cancelled' : 'pending'
    const commission = Number(a.profit ?? a.paid_profit ?? a.commission ?? 0)

    const { data: conv, error } = await admin.from('affiliate_conversions').upsert({
      owner_id: ownerId,
      partner: String(a.campaign_name ?? a.program ?? 'travelpayouts').slice(0, 60),
      external_id: String(a.action_id ?? a.id),
      sub_id: subId,
      amount_eur: Number(a.price ?? a.amount ?? 0),
      commission_eur: commission,
      status,
      occurred_at: a.created_at ?? a.booked_at ?? new Date().toISOString(),
    }, { onConflict: 'partner,external_id' }).select('id').single()
    if (error || !conv) { console.error(error?.message); continue }

    await admin.from('cashback_ledger').upsert({
      user_id: ownerId,
      amount_eur: Math.round(commission * CASHBACK_SHARE * 100) / 100,
      kind: 'earned',
      status,
      conversion_id: conv.id,
    }, { onConflict: 'conversion_id' })
    imported++
  }
  return json({ imported, total: actions.length })
})
