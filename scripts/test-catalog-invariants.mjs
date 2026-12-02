import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))

function loadEnv(file) {
  if (!existsSync(file)) return
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
    if (!match || match[1].startsWith('#')) continue
    if (process.env[match[1]] !== undefined) continue
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2')
  }
}

loadEnv(join(root, '.env'))
loadEnv(join(root, '.env.seed'))

const SUPABASE_URL =
  process.env.SUPABASE_URL ??
  process.env.VITE_SUPABASE_URL ??
  'https://fbzaixgarjalxubgwpko.supabase.co'
const ANON_KEY =
  process.env.SUPABASE_ANON_KEY ??
  process.env.VITE_SUPABASE_ANON_KEY ??
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZiemFpeGdhcmphbHh1Ymd3cGtvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI3NjAyNDgsImV4cCI6MjEwODMzNjI0OH0.aO9oeQzoh5XnX3s_PtR0VemL01R_YBydrVNxY5OFIW4'
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY

async function signIn(email, password) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(`sign in ${email}: ${JSON.stringify(data)}`)
  return data.access_token
}

async function rpc(token, fn, params) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
  })
  const text = await res.text()
  let data
  try { data = JSON.parse(text) } catch { data = text }
  if (!res.ok) throw new Error(`${fn}: ${res.status} ${text}`)
  return data
}

async function rest(token, path, init = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  })
  const text = await res.text()
  let data
  try { data = JSON.parse(text) } catch { data = text }
  if (!res.ok) throw new Error(`${path}: ${res.status} ${text}`)
  return data
}

async function serviceRest(path, init = {}) {
  if (!SERVICE_KEY) throw new Error('SUPABASE_SERVICE_ROLE_KEY is required for cleanup')
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`cleanup ${path}: ${res.status} ${text}`)
  return text ? JSON.parse(text) : null
}

function approx(a, b, eps = 1e-6) { return Math.abs(a - b) < eps }

async function main() {
  const ownerToken = await signIn('owner@demo.sabzi.test', 'admin123')
  const customerToken = await signIn('asha@demo.sabzi.test', 'demo123')

  const addresses = await rest(customerToken, 'addresses?select=id&limit=1')
  if (!addresses.length) throw new Error('customer has no address')
  const addressId = addresses[0].id

  const name = `Invariant Veg ${Date.now()}`
  const productId = await rpc(ownerToken, 'admin_save_product', {
    p_product: {
      id: null,
      name,
      hindi_name: 'Test',
      category_id: '11111111-1111-4111-8111-111111111101',
      description: 'invariant test product',
      image: '/images/tomato.jpg',
      price: 40,
      mrp: null,
      unit: 'kg',
      unit_label: 'kg',
      step: 0.25,
      min_order_qty: 0.5,
      stock_qty: 0,
      low_stock_threshold: 1,
      is_available: true,
      is_featured: false,
      origin: 'Test',
      storage_tip: 'Test',
    },
  })
  console.log('created product', productId)

  // Mandi purchase: 2 kg @ 30, transport 10, additional 5
  const requestId = randomUUID()
  const purchaseId = await rpc(ownerToken, 'admin_record_mandi_purchase', {
    p_supplier: 'Test Mandi',
    p_purchase_date: new Date().toISOString().slice(0, 10),
    p_items: [{ product_id: productId, quantity: 2, unit_cost: 30 }],
    p_transport_cost: 10,
    p_additional_expenses: 5,
    p_notes: 'invariant test',
    p_apply_inventory: true,
    p_client_request_id: requestId,
  })
  console.log('purchase', purchaseId)

  let product = (await rest(ownerToken, `products?id=eq.${productId}&select=stock_qty,avg_cost`))[0]
  console.log('after purchase stock/avg', product)
  if (!approx(product.stock_qty, 2)) throw new Error('stock did not increase to 2')
  // landed unit cost = (60 + 15)/2 = 37.5
  if (!approx(product.avg_cost, 37.5)) throw new Error(`avg_cost expected 37.5 got ${product.avg_cost}`)

  // duplicate submission must not double increase
  const duplicateId = await rpc(ownerToken, 'admin_record_mandi_purchase', {
    p_supplier: 'Test Mandi',
    p_purchase_date: new Date().toISOString().slice(0, 10),
    p_items: [{ product_id: productId, quantity: 2, unit_cost: 30 }],
    p_transport_cost: 10,
    p_additional_expenses: 5,
    p_notes: 'invariant test',
    p_apply_inventory: true,
    p_client_request_id: requestId,
  })
  console.log('duplicate purchase id', duplicateId)
  if (duplicateId !== purchaseId) throw new Error('duplicate did not return original id')
  product = (await rest(ownerToken, `products?id=eq.${productId}&select=stock_qty,avg_cost`))[0]
  if (!approx(product.stock_qty, 2)) throw new Error('duplicate increased stock')

  // spoilage -0.5
  await rpc(ownerToken, 'admin_record_stock_movement', {
    p_product_id: productId,
    p_delta: -0.5,
    p_movement_type: 'spoilage',
    p_note: 'rotten',
  })
  product = (await rest(ownerToken, `products?id=eq.${productId}&select=stock_qty`))[0]
  if (!approx(product.stock_qty, 1.5)) throw new Error('spoilage did not reduce stock')
  // spoilage positive should fail
  try {
    await rpc(ownerToken, 'admin_record_stock_movement', {
      p_product_id: productId,
      p_delta: 0.5,
      p_movement_type: 'spoilage',
      p_note: 'bad',
    })
    throw new Error('spoilage positive did not fail')
  } catch (e) {
    if (!/reduce stock/i.test(e.message)) throw e
  }

  // return +0.25
  await rpc(ownerToken, 'admin_record_stock_movement', {
    p_product_id: productId,
    p_delta: 0.25,
    p_movement_type: 'return',
    p_note: 'customer return',
  })
  product = (await rest(ownerToken, `products?id=eq.${productId}&select=stock_qty`))[0]
  if (!approx(product.stock_qty, 1.75)) throw new Error('return did not add stock')

  // adjustment below zero should fail
  try {
    await rpc(ownerToken, 'admin_record_stock_movement', {
      p_product_id: productId,
      p_delta: -10,
      p_movement_type: 'adjustment',
      p_note: 'too much',
    })
    throw new Error('negative adjustment did not fail')
  } catch (e) {
    if (!/below zero/i.test(e.message)) throw e
  }

  // weighted average second purchase
  await rpc(ownerToken, 'admin_record_mandi_purchase', {
    p_supplier: 'Test Mandi 2',
    p_purchase_date: new Date().toISOString().slice(0, 10),
    p_items: [{ product_id: productId, quantity: 1, unit_cost: 50 }],
    p_transport_cost: 0,
    p_additional_expenses: 0,
    p_notes: 'avg test',
    p_apply_inventory: true,
    p_client_request_id: randomUUID(),
  })
  product = (await rest(ownerToken, `products?id=eq.${productId}&select=stock_qty,avg_cost`))[0]
  // stock 2.75, avg = (1.75*37.5 + 1*50)/(2.75) = (65.625+50)/2.75 = 42.0454...
  console.log('after second purchase', product)
  if (!approx(product.stock_qty, 2.75)) throw new Error('second purchase stock')

  // insufficient stock order should fail
  const beforeStock = product.stock_qty
  try {
    await rpc(customerToken, 'place_order', {
      p_address_id: addressId,
      p_items: [{ product_id: productId, quantity: 10 }],
      p_payment_method: 'cod',
    })
    throw new Error('insufficient stock order did not fail')
  } catch (e) {
    if (!/available/i.test(e.message)) throw e
  }
  product = (await rest(ownerToken, `products?id=eq.${productId}&select=stock_qty`))[0]
  if (!approx(product.stock_qty, beforeStock)) throw new Error('failed order changed stock')

  // valid order 0.5 kg should succeed and reduce stock
  const orderId = await rpc(customerToken, 'place_order', {
    p_address_id: addressId,
    p_items: [{ product_id: productId, quantity: 0.5 }],
    p_payment_method: 'cod',
  })
  console.log('order', orderId)
  product = (await rest(ownerToken, `products?id=eq.${productId}&select=stock_qty`))[0]
  if (!approx(product.stock_qty, beforeStock - 0.5)) throw new Error('valid order did not reduce stock')

  // order item should snapshot unit_cost
  const items = await rest(ownerToken, `order_items?order_id=eq.${orderId}&select=unit_cost,quantity`)
  console.log('order item', items)
  if (!items.length) throw new Error('order item missing')
  if (typeof items[0].unit_cost !== 'number') throw new Error('unit_cost not snapshotted')

  // cancel restores stock
  await rpc(customerToken, 'cancel_order', { p_order_id: orderId, p_reason: 'test cancel' })
  product = (await rest(ownerToken, `products?id=eq.${productId}&select=stock_qty`))[0]
  if (!approx(product.stock_qty, beforeStock)) throw new Error('cancel did not restore stock')

  // cleanup: remove the throwaway product and everything it referenced
  if (SERVICE_KEY) {
    await serviceRest(`orders?id=eq.${orderId}`, { method: 'DELETE' })
    const items = await serviceRest(
      `mandi_purchase_items?select=purchase_id&product_id=eq.${productId}`,
    )
    for (const purchaseId of new Set((items ?? []).map((item) => item.purchase_id))) {
      await serviceRest(`mandi_purchases?id=eq.${purchaseId}`, { method: 'DELETE' })
    }
    await serviceRest(`inventory_movements?product_id=eq.${productId}`, { method: 'DELETE' })
    await serviceRest(`products?id=eq.${productId}`, { method: 'DELETE' })
    console.log('cleaned up test product and related records')
  } else {
    // Without a service key the archived product is hidden from the shop but
    // stays in the database.
    await rpc(ownerToken, 'admin_set_product_flags', { p_product_id: productId, p_is_archived: true })
  }
  console.log('ALL INVARIANTS PASSED')
}

main().catch((e) => {
  console.error('FAILED:', e.message)
  process.exit(1)
})
