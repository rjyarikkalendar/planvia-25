import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
  const adminEmails = (Deno.env.get('ADMIN_EMAILS') || '')
    .split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)

  try {
    const url = new URL(req.url)
    const parts = url.pathname.split('/').filter(Boolean)
    // Expected: [..., 'user', 'delete', '{id}']
    const userIdx = parts.lastIndexOf('user')
    const action = userIdx >= 0 ? parts[userIdx + 1] : undefined
    const pathId = userIdx >= 0 ? parts[userIdx + 2] : undefined

    if (action !== 'delete') {
      return new Response(JSON.stringify({ error: 'Not Found' }), {
        status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    if (req.method !== 'POST' && req.method !== 'DELETE') {
      return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
        status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const authHeader = req.headers.get('Authorization') || ''
    const token = authHeader.replace(/^Bearer\s+/i, '')
    if (!token) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    })
    const { data: userData, error: userErr } = await userClient.auth.getUser()
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    let targetId: string | null = null
    if (pathId && /^[0-9a-f-]{36}$/i.test(pathId)) targetId = pathId
    if (!targetId) targetId = url.searchParams.get('id')
    if (!targetId) {
      try {
        const body = await req.json().catch(() => ({}))
        if (body?.id) targetId = String(body.id)
      } catch { /* noop */ }
    }
    if (!targetId) targetId = userData.user.id

    const callerEmail = (userData.user.email || '').toLowerCase()
    const isAdmin = adminEmails.includes(callerEmail)
    const isSelf = targetId === userData.user.id

    if (!isSelf && !isAdmin) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const admin = createClient(supabaseUrl, serviceKey)

    try { await admin.from('trip_plans').delete().eq('user_id', targetId) } catch (e) { console.warn('trip_plans cleanup', e) }
    try { await admin.from('profiles').delete().eq('id', targetId) } catch (e) { console.warn('profiles cleanup', e) }

    const { error: authDelErr } = await admin.auth.admin.deleteUser(targetId)
    if (authDelErr) {
      console.error('auth.admin.deleteUser failed:', authDelErr)
      return new Response(JSON.stringify({ error: authDelErr.message }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ success: true, id: targetId }), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (e: any) {
    console.error('user/delete error:', e)
    return new Response(JSON.stringify({ error: e?.message || 'Internal error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
