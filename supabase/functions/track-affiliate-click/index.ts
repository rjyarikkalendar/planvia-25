import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors'
import { createClient } from 'npm:@supabase/supabase-js@2'

// Logs a Pro-page view or partner click and (for clicks) redirects to the partner
// with the creator's handle as sub_id. Only whitelisted partner hosts are allowed.
const ALLOWED_HOSTS = [
  'tpemd.com', 'tp.media', 'tpx.lt', 'klook.tpx.lt', 'aviasales.com', 'hotellook.com',
  'omio.com', 'www.omio.com', 'thetrainline.com', 'www.thetrainline.com', 'raileurope.com',
  'www.raileurope.com', '12go.asia', 'www.klook.com', 'www.wanderu.com', 'airalo.com', 'www.airalo.com',
  'discovercars.com', 'www.discovercars.com', 'yourplanvia.com', 'goplanvia.com', 'www.goplanvia.com',
]
const UUID = /^[0-9a-f-]{36}$/i
const HANDLE = /^[a-z0-9][a-z0-9_-]{2,29}$/

function withSubId(target: URL, subId: string) {
  const h = target.hostname
  if (h.endsWith('tpemd.com') || h.endsWith('tp.media')) {
    // Travelpayouts marker format: <marker>.<sub_id>
    const marker = (target.searchParams.get('shmarker') || '720088').split('.')[0]
    target.searchParams.set('shmarker', `${marker}.${subId}`)
  }
  target.searchParams.set('sub_id', subId)
  return target
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const url = new URL(req.url)
  const handle = (url.searchParams.get('h') || '').toLowerCase()
  const kind = url.searchParams.get('kind') === 'view' ? 'view' : 'click'
  const plan = url.searchParams.get('plan')
  const client = url.searchParams.get('c')
  const partner = (url.searchParams.get('partner') || '').slice(0, 40) || null
  const to = url.searchParams.get('to')

  if (!HANDLE.test(handle)) return new Response('bad_handle', { status: 400, headers: corsHeaders })

  let target: URL | null = null
  if (kind === 'click') {
    try { target = new URL(to || '') } catch { target = null }
    if (!target || target.protocol !== 'https:' || !ALLOWED_HOSTS.some((d) => target!.hostname === d || target!.hostname.endsWith('.' + d))) {
      return new Response('bad_target', { status: 400, headers: corsHeaders })
    }
  }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: profile } = await admin.from('pro_profiles').select('user_id').eq('handle', handle).maybeSingle()
  const subId = client && UUID.test(client) ? `${handle}_${client.slice(0, 8)}` : handle

  if (profile?.user_id) {
    const { error } = await admin.from('affiliate_clicks').insert({
      owner_id: profile.user_id,
      sub_id: subId,
      trip_plan_id: plan && UUID.test(plan) ? plan : null,
      client_id: client && UUID.test(client) ? client : null,
      kind,
      partner,
    })
    if (error) console.error('click insert failed', error.message)
  }

  if (kind === 'view') return new Response(null, { status: 204, headers: corsHeaders })
  return new Response(null, { status: 302, headers: { ...corsHeaders, Location: withSubId(target!, subId).toString() } })
})
