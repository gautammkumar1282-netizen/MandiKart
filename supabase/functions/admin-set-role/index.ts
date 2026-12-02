import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)

  try {
    const url = Deno.env.get('SUPABASE_URL')
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!url || !anonKey || !serviceKey) {
      return json({ error: 'Supabase function secrets are incomplete.' }, 500)
    }

    const authorization = req.headers.get('Authorization')
    if (!authorization) return json({ error: 'Authentication is required.' }, 401)
    const caller = createClient(url, anonKey, { auth: { persistSession: false } })
    const { data: userData, error: userError } = await caller.auth.getUser(
      authorization.replace(/^Bearer\s+/i, ''),
    )
    if (userError || !userData.user) return json({ error: 'Invalid session.' }, 401)

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
    const { data: callerProfile } = await admin
      .from('profiles')
      .select('role,is_active')
      .eq('id', userData.user.id)
      .maybeSingle()
    if (!callerProfile || callerProfile.role !== 'admin' || !callerProfile.is_active) {
      return json({ error: 'Administrator access is required.' }, 403)
    }

    const body = (await req.json()) as { id?: string; role?: string }
    if (!body.id || !body.role) return json({ error: 'Profile id and role are required.' }, 400)
    if (body.id === userData.user.id) {
      return json({ error: 'You cannot change your own role.' }, 400)
    }
    if (!['customer', 'admin', 'delivery'].includes(body.role)) {
      return json({ error: 'Choose a valid role.' }, 400)
    }

    const { data: target, error: targetError } = await admin
      .from('profiles')
      .select('id,role,full_name,phone,is_active')
      .eq('id', body.id)
      .maybeSingle()
    if (targetError || !target) return json({ error: 'Profile not found.' }, 404)

    if (target.role === 'delivery' && body.role !== 'delivery') {
      const { count, error: jobsError } = await admin
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('assigned_employee_id', target.id)
        .in('status', ['assigned', 'picked_up', 'out_for_delivery'])
      if (jobsError) throw new Error(jobsError.message)
      if ((count ?? 0) > 0) {
        return json(
          { error: 'Reassign active deliveries before changing the rider role.' },
          400,
        )
      }
    }
    if (target.role === 'admin' && body.role !== 'admin') {
      const { count } = await admin
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'admin')
        .eq('is_active', true)
      if ((count ?? 0) <= 1) {
        return json({ error: 'The last active administrator cannot be demoted.' }, 400)
      }
    }
    if (body.role === 'delivery' && !target.phone) {
      return json(
        { error: 'Add a valid mobile number to the profile before making it a delivery account.' },
        400,
      )
    }

    const { error: updateError } = await admin
      .from('profiles')
      .update({ role: body.role })
      .eq('id', body.id)
    if (updateError) throw new Error(updateError.message)

    if (body.role === 'delivery') {
      const { error: employeeError } = await admin.from('delivery_employees').upsert({
        id: target.id,
        name: target.full_name,
        phone: target.phone,
        vehicle: '',
        is_active: target.is_active,
        is_on_duty: false,
      })
      if (employeeError) throw new Error(employeeError.message)

      const { error: compensationError } = await admin
        .from('delivery_compensation')
        .upsert({ employee_id: target.id })
      if (compensationError) throw new Error(compensationError.message)
    } else {
      await admin
        .from('delivery_employees')
        .update({ is_active: false, is_on_duty: false })
        .eq('id', target.id)
    }

    return json({ ok: true })
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : 'The role could not be changed.' },
      400,
    )
  }
})
