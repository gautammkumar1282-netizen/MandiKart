// Reports whether the live Supabase project has every table, column, enum
// value and RPC that the app needs. Read-only.
//
//   node --env-file=.env.seed scripts/verify-schema.mjs
//
// Exits 1 when something required is missing, so it can gate a deploy.

const url = process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!url || !serviceKey) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (for example in .env.seed).')
  process.exit(1)
}

const headers = {
  apikey: serviceKey,
  Authorization: `Bearer ${serviceKey}`,
}

const requiredTables = {
  profiles: [
    'id', 'role', 'full_name', 'phone', 'email', 'is_active', 'created_at', 'updated_at',
  ],
  addresses: [
    'id', 'customer_id', 'label', 'contact_name', 'phone', 'line1', 'line2', 'landmark',
    'city', 'pincode', 'is_default', 'latitude', 'longitude', 'geocoded_at',
  ],
  categories: [
    'id', 'slug', 'name', 'hindi_name', 'description', 'image', 'accent', 'sort_order',
    'is_active',
  ],
  products: [
    'id', 'slug', 'name', 'hindi_name', 'category_id', 'description', 'image', 'price',
    'mrp', 'unit', 'unit_label', 'step', 'stock_qty', 'low_stock_threshold', 'is_available',
    'is_featured', 'is_archived', 'origin', 'storage_tip', 'min_order_qty', 'avg_cost',
  ],
  store_settings: [
    'id', 'store_name', 'tagline', 'phone', 'email', 'address', 'city', 'opening_hours',
    'upi_id', 'is_accepting_orders', 'delivery_radius_km', 'delivery_fee',
    'free_delivery_threshold', 'serviceable_pincodes', 'delivery_estimate', 'latitude',
    'longitude',
  ],
  delivery_employees: [
    'id', 'name', 'phone', 'vehicle', 'is_active', 'is_on_duty', 'joined_at',
  ],
  delivery_compensation: ['employee_id', 'pay_model', 'pay_rate'],
  orders: [
    'id', 'order_number', 'customer_id', 'address_id', 'address_snapshot', 'customer_name',
    'customer_phone', 'subtotal', 'delivery_fee', 'total', 'payment_method', 'payment_status',
    'status', 'assigned_employee_id', 'assigned_at', 'picked_up_at', 'out_for_delivery_at',
    'delivered_at', 'cancelled_at', 'customer_note', 'upi_reference', 'cancellation_reason',
    'gateway_provider', 'gateway_order_id', 'gateway_payment_id', 'gateway_status',
    'payment_failure_reason',
  ],
  order_items: [
    'id', 'order_id', 'product_id', 'name', 'hindi_name', 'image', 'unit', 'unit_label',
    'unit_price', 'quantity', 'line_total', 'unit_cost',
  ],
  order_events: ['id', 'order_id', 'status', 'note', 'actor', 'actor_id', 'created_at'],
  payments: [
    'id', 'order_id', 'method', 'status', 'amount', 'upi_reference', 'verified_by',
    'verified_at', 'provider', 'provider_order_id', 'provider_payment_id',
    'provider_signature', 'gateway_status', 'failure_reason',
  ],
  order_otp_secrets: [
    'order_id', 'otp_hash', 'expires_at', 'attempt_count', 'locked_until', 'last_attempt_at',
    'verified_at', 'verification_token', 'verification_expires_at',
  ],
  order_otps: ['order_id', 'otp_code', 'expires_at'],
  delivery_assignments: [
    'id', 'order_id', 'employee_id', 'assigned_by', 'assigned_at', 'picked_up_at',
    'out_for_delivery_at', 'delivered_at', 'released_at',
  ],
  delivery_locations: [
    'order_id', 'employee_id', 'latitude', 'longitude', 'accuracy_m', 'updated_at',
  ],
  inventory_movements: [
    'id', 'product_id', 'movement_type', 'quantity', 'note', 'order_id', 'created_by',
    'unit_cost',
  ],
  mandi_purchases: [
    'id', 'supplier', 'purchase_date', 'transport_cost', 'notes', 'total_cost',
    'applied_to_inventory', 'created_by', 'additional_expenses', 'client_request_id',
  ],
  mandi_purchase_items: [
    'id', 'purchase_id', 'product_id', 'product_name', 'quantity', 'unit_label', 'unit_cost',
    'line_total', 'allocated_cost', 'landed_unit_cost',
  ],
  expenses: ['id', 'expense_date', 'category', 'description', 'amount', 'created_by'],
}

const requiredRpcs = [
  'is_admin',
  'is_delivery',
  'is_active_user',
  'can_view_order',
  'order_belongs_to_customer',
  'customer_can_view_employee',
  'place_order',
  'cancel_order',
  'admin_set_order_status',
  'admin_assign_delivery',
  'admin_mark_payment',
  'admin_save_product',
  'admin_set_product_flags',
  'admin_adjust_stock',
  'admin_record_stock_movement',
  'admin_record_mandi_purchase',
  'admin_set_profile_active',
  'set_employee_duty',
  'save_store_settings',
  'delivery_start',
  'delivery_confirm_pickup',
  'delivery_complete',
  'delivery_verify_otp',
  'get_delivery_otp',
  'admin_reset_delivery_otp',
  'apply_gateway_payment',
  'delivery_update_location',
  'delivery_clear_location',
]

const requiredOrderStatuses = [
  'placed',
  'confirmed',
  'packed',
  'assigned',
  'picked_up',
  'out_for_delivery',
  'delivered',
  'cancelled',
]

const problems = []
const oks = []

function ok(label) {
  oks.push(label)
}

function missing(label) {
  problems.push(label)
}

const schemaResponse = await fetch(`${url}/rest/v1/`, {
  headers: { ...headers, Accept: 'application/openapi+json' },
})

if (!schemaResponse.ok) {
  console.error(`Could not read the PostgREST schema: ${schemaResponse.status}`)
  console.error(await schemaResponse.text())
  process.exit(1)
}

const schema = await schemaResponse.json()
const definitions = schema.definitions ?? {}
const paths = schema.paths ?? {}

for (const [table, columns] of Object.entries(requiredTables)) {
  const definition = definitions[table]
  if (!definition) {
    missing(`table public.${table}`)
    continue
  }
  ok(`table public.${table}`)
  const existing = Object.keys(definition.properties ?? {})
  for (const column of columns) {
    if (existing.includes(column)) ok(`column ${table}.${column}`)
    else missing(`column ${table}.${column}`)
  }
}

for (const rpc of requiredRpcs) {
  if (paths[`/rpc/${rpc}`]) ok(`rpc ${rpc}()`)
  else missing(`rpc ${rpc}()`)
}

async function checkEnum(label, query) {
  const response = await fetch(`${url}/rest/v1/${query}`, { headers })
  if (response.ok) {
    ok(label)
    return
  }
  const body = await response.text()
  missing(`${label} (${response.status} ${body.slice(0, 140)})`)
}

await checkEnum("enum payment_method value 'razorpay'", 'orders?select=id&payment_method=eq.razorpay&limit=0')
await checkEnum("enum payment_method value 'cod'", 'orders?select=id&payment_method=eq.cod&limit=0')

for (const status of requiredOrderStatuses) {
  await checkEnum(`enum order_status value '${status}'`, `orders?select=id&status=eq.${status}&limit=0`)
}

const bucketResponse = await fetch(`${url}/storage/v1/bucket`, { headers })
if (bucketResponse.ok) {
  const buckets = await bucketResponse.json()
  if (buckets.some((bucket) => bucket.name === 'products' && bucket.public)) {
    ok("storage bucket 'products' (public)")
  } else {
    missing("storage bucket 'products' (public)")
  }
} else {
  missing(`storage buckets (${bucketResponse.status})`)
}

console.log(`Checked ${oks.length + problems.length} requirements.`)
for (const label of problems) console.log(`  MISSING  ${label}`)

if (problems.length === 0) {
  console.log('Schema is up to date. Every required table, column, enum value and RPC exists.')
  process.exit(0)
}

// Only print the passing checks when something is wrong and the list is short,
// otherwise the report gets noisy.
if (process.argv.includes('--all')) {
  for (const label of oks) console.log(`  OK       ${label}`)
}

console.error(`\n${problems.length} requirement(s) missing.`)
process.exit(1)
