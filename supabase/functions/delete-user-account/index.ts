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

    // Determine target user id: from URL path /delete-user-account/{id}, query ?id=, or JSON body { id }
    let targetId: string | null = null
    const url = new URL(req.url)
    const pathParts = url.pathname.split('/').filter(Boolean)
    const last = pathParts[pathParts.length - 1]
    if (last && last !== 'delete-user-account' && /^[0-9a-f-]{36}$/i.test(last)) {
      targetId = last
    }
    if (!targetId) targetId = url.searchParams.get('id')
    if (!targetId && req.method !== 'GET') {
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

    // Delete app-level data (plans, places, profile) via SECURITY DEFINER function
    const { error: rpcErr } = await admin.rpc('delete_user_account_data', { p_user_id: targetId })
    if (rpcErr) {
      console.error('delete_user_account_data failed:', rpcErr)
      return new Response(JSON.stringify({ error: rpcErr.message }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // Delete auth user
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
    console.error('delete-user-account error:', e)
    return new Response(JSON.stringify({ error: e?.message || 'Internal error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
