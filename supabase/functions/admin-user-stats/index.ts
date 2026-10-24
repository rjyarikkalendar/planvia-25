import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'

// Admin-only aggregate user analytics from our own database (no personal data returned).
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const url = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const token = (req.headers.get('Authorization') || '').replace('Bearer ', '')
  const { data: u } = await admin.auth.getUser(token)
  if (!u?.user) return json({ error: 'unauthorized' }, 401)
  const { data: isAdmin } = await admin.rpc('has_role', { _user_id: u.user.id, _role: 'admin' })
  if (!isAdmin) return json({ error: 'forbidden' }, 403)

  let days = 30
  try { const b = await req.json(); if ([7, 30, 90, 365].includes(b?.days)) days = b.days } catch { /* default */ }
  const since = new Date(Date.now() - days * 864e5).toISOString()

  // All auth users (paged)
  const users: { id: string; created_at: string; last_sign_in_at?: string; provider: string }[] = []
  for (let page = 1; page < 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
    if (error) return json({ error: error.message }, 500)
    for (const x of data.users) users.push({ id: x.id, created_at: x.created_at, last_sign_in_at: x.last_sign_in_at ?? undefined, provider: (x.app_metadata?.provider as string) || 'email' })
    if (data.users.length < 1000) break
  }

  const [plansRes, logRes, subsRes, conciergeRes] = await Promise.all([
    admin.from('trip_plans').select('user_id, created_at, generation_status').gte('created_at', since).limit(50000),
    admin.from('plan_creation_log').select('user_id, fingerprint, created_at').gte('created_at', since).limit(50000),
    admin.from('user_subscriptions').select('user_id, status, plan_tier').in('status', ['active', 'trialing']),
    admin.from('concierge_messages').select('user_id, created_at').eq('role', 'user').gte('created_at', since).limit(50000),
  ])
  const plans = plansRes.data || []
  const log = logRes.data || []
  const conc = (conciergeRes.data || []) as { user_id: string; created_at: string }[]

  const newUsers = users.filter((x) => x.created_at >= since)
  const newIds = new Set(newUsers.map((x) => x.id))
  const creators = new Set(plans.filter((p) => p.user_id).map((p) => p.user_id))
  const anonDevices = new Set(log.filter((l) => !l.user_id && l.fingerprint).map((l) => l.fingerprint))
  const activeUsers = new Set([...users.filter((x) => x.last_sign_in_at && x.last_sign_in_at >= since).map((x) => x.id), ...creators, ...conc.map((c) => c.user_id)])

  const byDay: Record<string, { signups: number; plans: number; anon_plans: number }> = {}
  const day = (s: string) => s.slice(0, 10)
  const bump = (d: string, k: 'signups' | 'plans' | 'anon_plans') => { (byDay[d] ??= { signups: 0, plans: 0, anon_plans: 0 })[k]++ }
  newUsers.forEach((x) => bump(day(x.created_at), 'signups'))
  plans.forEach((p) => p.created_at && bump(day(p.created_at), p.user_id ? 'plans' : 'anon_plans'))

  const providers: Record<string, number> = {}
  newUsers.forEach((x) => { providers[x.provider] = (providers[x.provider] || 0) + 1 })

  return json({
    days,
    totals: { users: users.length, plus: (subsRes.data || []).length },
    period: {
      new_users: newUsers.length,
      active_users: activeUsers.size,
      plans_total: plans.length,
      plans_registered: plans.filter((p) => p.user_id).length,
      plans_anonymous: plans.filter((p) => !p.user_id).length,
      plans_failed: plans.filter((p) => p.generation_status === 'error' || p.generation_status === 'failed').length,
      anonymous_devices: anonDevices.size,
      plan_creators: creators.size,
      new_users_with_plan: [...newIds].filter((id) => creators.has(id)).length,
      concierge_users: new Set(conc.map((c) => c.user_id)).size,
      concierge_questions: conc.length,
    },
    providers,
    daily: Object.entries(byDay).sort(([a], [b]) => b.localeCompare(a)).map(([date, v]) => ({ date, ...v })),
  })
})
