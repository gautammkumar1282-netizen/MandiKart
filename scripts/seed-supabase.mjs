import { createClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!url || !anonKey || !serviceKey) {
  console.error(
    'Set SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY (for example in .env.seed).',
  )
  process.exit(1)
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
})

const demo = [
  {
    email: 'asha@demo.sabzi.test',
    password: 'demo123',
    name: 'Asha Kulkarni',
    phone: '9876543210',
    role: 'customer',
  },
  {
    email: 'owner@demo.sabzi.test',
    password: 'admin123',
    name: 'MandiKart Store Owner',
    phone: '9000000001',
    role: 'admin',
  },
  {
    email: '9000000002@rider.mandikart.app',
    password: 'rider123',
    name: 'Ravi Pawar',
    phone: '9000000002',
    role: 'delivery',
  },
]

function fail(label, error) {
  if (error) throw new Error(`${label}: ${error.message}`)
}

async function findUser(email, phone) {
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 })
    fail('Could not list auth users', error)
    const user = data.users.find(
      (entry) =>
        entry.email?.toLowerCase() === email ||
        (phone && entry.user_metadata?.phone === phone),
    )
    if (user) return user
    if (data.users.length < 1000) return null
  }
  return null
}

async function ensureUser(entry) {
  const existing = await findUser(entry.email, entry.role === 'delivery' ? entry.phone : undefined)
  let id = existing?.id
  if (id) {
    const { error } = await admin.auth.admin.updateUserById(id, {
      email: entry.email,
      password: entry.password,
      email_confirm: true,
      user_metadata: { full_name: entry.name, phone: entry.phone },
    })
    fail(`Could not update ${entry.email}`, error)
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email: entry.email,
      password: entry.password,
      email_confirm: true,
      user_metadata: { full_name: entry.name, phone: entry.phone },
    })
    fail(`Could not create ${entry.email}`, error)
    id = data.user.id
  }

  const { error: profileError } = await admin.from('profiles').upsert({
    id,
    role: entry.role,
    full_name: entry.name,
    phone: entry.phone,
    email: entry.email,
    is_active: true,
  })
  fail(`Could not seed profile ${entry.email}`, profileError)
  return id
}

async function signIn(email, password) {
  const client = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  fail(`Could not sign in ${email}`, error)
  return { client, userId: data.user.id }
}

async function main() {
  const { data: products, error: productError } = await admin
    .from('products')
    .select('id,slug,price')
    .eq('is_archived', false)
  fail('Could not load products', productError)
  if (!products?.length) {
    throw new Error('No products found. Run supabase/seed.sql (or supabase db reset) before this script.')
  }
  const productBySlug = new Map(products.map((product) => [product.slug, product]))

  const ids = {}
  for (const entry of demo) ids[entry.role] = await ensureUser(entry)

  if (ids.delivery) {
    const rider = demo.find((entry) => entry.role === 'delivery')
    const { error: employeeError } = await admin.from('delivery_employees').upsert({
      id: ids.delivery,
      name: rider.name,
      phone: rider.phone,
      vehicle: 'Honda Activa - MH12 AB 4821',
      is_active: true,
      is_on_duty: true,
    })
    fail('Could not seed delivery employee', employeeError)
    const { error: compensationError } = await admin
      .from('delivery_compensation')
      .upsert({ employee_id: ids.delivery, pay_model: 'per_delivery', pay_rate: 60 })
    fail('Could not seed delivery compensation', compensationError)
  }

  const { error: addressDeleteError } = await admin
    .from('addresses')
    .delete()
    .eq('customer_id', ids.customer)
  fail('Could not clear demo addresses', addressDeleteError)

  const { data: addresses, error: addressError } = await admin
    .from('addresses')
    .insert([
      {
        customer_id: ids.customer,
        label: 'Home',
        contact_name: 'Asha Kulkarni',
        phone: '9876543210',
        line1: 'Flat 302, Shree Residency',
        line2: 'Sector 5, Rajnagar Extension',
        landmark: 'Near Rajnagar Extension market',
        city: 'Ghaziabad',
        pincode: '201017',
        is_default: true,
      },
      {
        customer_id: ids.customer,
        label: 'Office',
        contact_name: 'Asha Kulkarni',
        phone: '9876543210',
        line1: '3rd floor, Mahagun Metro Mall',
        line2: 'Sector 3, Vaishali',
        landmark: 'Near Vaishali metro station',
        city: 'Ghaziabad',
        pincode: '201010',
        is_default: false,
      },
    ])
    .select('id,label')
  fail('Could not seed demo addresses', addressError)

  const { count, error: countError } = await admin
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('customer_id', ids.customer)
  fail('Could not check demo orders', countError)
  if (count && count > 0) {
    console.log('Demo users, addresses and catalog are ready. Existing demo orders were left untouched.')
    return
  }

  const customer = await signIn('asha@demo.sabzi.test', 'demo123')
  const owner = await signIn('owner@demo.sabzi.test', 'admin123')
  const rider = await signIn('9000000002@rider.mandikart.app', 'rider123')
  const home = addresses.find((address) => address.label === 'Home')?.id
  const office = addresses.find((address) => address.label === 'Office')?.id

  async function place(addressId, items, method, note, upiReference) {
    const { data, error } = await customer.client.rpc('place_order', {
      p_address_id: addressId,
      p_items: items.map(([slug, quantity]) => ({
        product_id: productBySlug.get(slug).id,
        quantity,
      })),
      p_payment_method: method,
      p_customer_note: note,
      p_upi_reference: upiReference ?? null,
    })
    fail('Could not place demo order', error)
    return data
  }

  async function advance(orderId, status) {
    const { error } = await owner.client.rpc('admin_set_order_status', {
      p_order_id: orderId,
      p_status: status,
    })
    fail(`Could not mark order ${status}`, error)
  }

  async function assign(orderId) {
    const { error } = await owner.client.rpc('admin_assign_delivery', {
      p_order_id: orderId,
      p_employee_id: ids.delivery,
    })
    fail('Could not assign demo delivery', error)
  }

  const assignedOrder = await place(
    home,
    [
      ['tomato', 1],
      ['potato', 1],
      ['coriander', 1],
    ],
    'cod',
    'Please ring the bell twice.',
  )
  await advance(assignedOrder, 'confirmed')
  await advance(assignedOrder, 'packed')
  await assign(assignedOrder)

  const deliveredOrder = await place(
    office,
    [
      ['spinach', 2],
      ['carrot', 0.5],
    ],
    'upi',
    'Leave with the security desk if I do not answer.',
    'UPI-DEMO-1042',
  )
  await advance(deliveredOrder, 'confirmed')
  await advance(deliveredOrder, 'packed')
  await assign(deliveredOrder)

  const { data: otpRow, error: otpError } = await customer.client
    .from('order_otps')
    .select('otp_code')
    .eq('order_id', deliveredOrder)
    .single()
  fail('Could not read demo order OTP', otpError)

  const { error: pickupError } = await rider.client.rpc('delivery_confirm_pickup', {
    p_order_id: deliveredOrder,
  })
  fail('Could not confirm demo pickup', pickupError)
  const { error: startError } = await rider.client.rpc('delivery_start', {
    p_order_id: deliveredOrder,
  })
  fail('Could not start demo delivery', startError)
  const { error: completeError } = await rider.client.rpc('delivery_complete', {
    p_order_id: deliveredOrder,
    p_otp: otpRow.otp_code,
    p_cod_collected: false,
  })
  fail('Could not complete demo delivery', completeError)

  await place(
    home,
    [
      ['capsicum', 0.5],
      ['lemon', 1],
    ],
    'cod',
    'Extra lemons if available.',
  )

  console.log('Seeded demo users and orders:')
  console.log(`  customer  asha@demo.sabzi.test  / demo123`)
  console.log(`  owner     owner@demo.sabzi.test / admin123`)
  console.log(`  rider     9000000002 / rider123`)
  console.log(`  orders    ${assignedOrder} (assigned), ${deliveredOrder} (delivered), 1 placed`)
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
