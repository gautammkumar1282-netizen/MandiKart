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

function requiredString(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} is required.`)
  return value.trim()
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
    const token = authorization.replace(/^Bearer\s+/i, '')
    const caller = createClient(url, anonKey, { auth: { persistSession: false } })
    const { data: userData, error: userError } = await caller.auth.getUser(token)
    if (userError || !userData.user) return json({ error: 'Invalid session.' }, 401)

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
    const { data: callerProfile, error: callerError } = await admin
      .from('profiles')
      .select('role,is_active')
      .eq('id', userData.user.id)
      .maybeSingle()
    if (callerError || !callerProfile || callerProfile.role !== 'admin' || !callerProfile.is_active) {
      return json({ error: 'Administrator access is required.' }, 403)
    }

    const body = (await req.json()) as Record<string, unknown>
    const id = typeof body.id === 'string' && body.id ? body.id : null
    const name = requiredString(body.name, 'Employee name')
    const phone = requiredString(body.phone, 'Phone')
    const vehicle = typeof body.vehicle === 'string' ? body.vehicle.trim() : ''
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    const isActive = Boolean(body.isActive)
    const isOnDuty = isActive && Boolean(body.isOnDuty)
    const payModel = requiredString(body.payModel, 'Pay model')
    const payRate = Number(body.payRate)

    if (!/^[6-9][0-9]{9}$/.test(phone)) throw new Error('Enter a valid 10-digit mobile number.')
    if (!['per_delivery', 'fixed_salary', 'commission'].includes(payModel)) {
      throw new Error('Choose a valid pay model.')
    }
    if (!Number.isFinite(payRate) || payRate < 0) throw new Error('Pay rate cannot be negative.')
    if (!id && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      throw new Error('Enter a valid email address for the rider login.')
    }
    if (!id && password.length < 6) throw new Error('Set a password of at least 6 characters.')
    if (password && password.length < 6) throw new Error('Use at least 6 characters for the password.')

    let userId = id
    if (userId) {
      const { data: existing, error: existingError } = await admin
        .from('profiles')
        .select('role')
        .eq('id', userId)
        .maybeSingle()
      if (existingError || !existing || existing.role !== 'delivery') {
        return json({ error: 'Delivery employee not found.' }, 404)
      }
      if (!isActive) {
        const { count, error: jobsError } = await admin
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .eq('assigned_employee_id', userId)
          .in('status', ['assigned', 'picked_up', 'out_for_delivery'])
        if (jobsError) throw new Error(jobsError.message)
        if ((count ?? 0) > 0) {
          return json(
            { error: 'Reassign active deliveries before deactivating this rider.' },
            400,
          )
        }
      }

      const authPatch: Record<string, unknown> = {
        email_confirm: true,
        user_metadata: { full_name: name, phone },
      }
      if (email) authPatch.email = email
      if (password) authPatch.password = password
      const { error: authError } = await admin.auth.admin.updateUserById(userId, authPatch)
      if (authError) throw new Error(authError.message)

      const { error: profileError } = await admin
        .from('profiles')
        .update({
          full_name: name,
          phone,
          email: email || null,
          is_active: isActive,
        })
        .eq('id', userId)
      if (profileError) throw new Error(profileError.message)
    } else {
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: name, phone },
      })
      if (createError || !created.user) throw new Error(createError?.message ?? 'User creation failed.')
      userId = created.user.id

      const { error: profileError } = await admin
        .from('profiles')
        .update({ role: 'delivery', full_name: name, phone, email, is_active: isActive })
        .eq('id', userId)
      if (profileError) throw new Error(profileError.message)
    }

    const { error: employeeError } = await admin.from('delivery_employees').upsert({
      id: userId,
      name,
      phone,
      vehicle,
      is_active: isActive,
      is_on_duty: isOnDuty,
    })
    if (employeeError) throw new Error(employeeError.message)

    const { error: compensationError } = await admin.from('delivery_compensation').upsert({
      employee_id: userId,
      pay_model: payModel,
      pay_rate: payRate,
    })
    if (compensationError) throw new Error(compensationError.message)

    return json({ id: userId })
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : 'The employee could not be saved.' },
      400,
    )
  }
})
