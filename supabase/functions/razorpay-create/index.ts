import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  corsHeaders,
  json,
  razorpayAuthorization,
  requireEnv,
} from '../_shared/razorpay.ts'

/**
 * Creates (or reuses) a Razorpay order for a pending MandiKart order.
 *
 * The browser never supplies the amount: the Edge Function reads it from the
 * order row owned by the caller. Razorpay credentials stay server-side.
 */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)

  try {
    const url = requireEnv('SUPABASE_URL')
    const anonKey = requireEnv('SUPABASE_ANON_KEY')
    const serviceKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY')
    const keyId = Deno.env.get('RAZORPAY_KEY_ID') ?? ''
    const keySecret = Deno.env.get('RAZORPAY_KEY_SECRET') ?? ''
    if (!keyId || !keySecret) {
      return json(
        {
          error:
            'Online payments are not configured yet. Choose cash on delivery or pay the store UPI ID directly.',
        },
        503,
      )
    }

    const authorization = req.headers.get('Authorization')
    if (!authorization) return json({ error: 'Authentication is required.' }, 401)
    const token = authorization.replace(/^Bearer\s+/i, '')
    const caller = createClient(url, anonKey, { auth: { persistSession: false } })
    const { data: userData, error: userError } = await caller.auth.getUser(token)
    if (userError || !userData.user) return json({ error: 'Invalid session.' }, 401)

    const body = (await req.json()) as { orderId?: unknown }
    const orderId = typeof body.orderId === 'string' ? body.orderId : ''
    if (!orderId) return json({ error: 'Order id is required.' }, 400)

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
    const { data: order, error: orderError } = await admin
      .from('orders')
      .select(
        'id,order_number,customer_id,customer_name,customer_phone,total,payment_method,payment_status,status,gateway_order_id',
      )
      .eq('id', orderId)
      .maybeSingle()
    if (orderError) throw new Error(orderError.message)
    if (!order) return json({ error: 'Order not found.' }, 404)
    if (order.customer_id !== userData.user.id) {
      return json({ error: 'This order belongs to another account.' }, 403)
    }
    if (order.payment_method !== 'razorpay') {
      return json({ error: 'This order is not an online-payment order.' }, 400)
    }
    if (order.payment_status === 'paid') {
      return json({ error: 'This order is already paid.' }, 409)
    }
    if (order.status === 'cancelled') {
      return json({ error: 'This order was cancelled.' }, 400)
    }

    const { data: settings } = await admin
      .from('store_settings')
      .select('store_name')
      .eq('id', true)
      .maybeSingle()
    const storeName =
      settings && typeof settings.store_name === 'string' ? settings.store_name : 'MandiKart'

    let gatewayOrderId: string | null = order.gateway_order_id
    let amountPaise = Math.round(Number(order.total) * 100)
    let currency = 'INR'

    if (!gatewayOrderId) {
      const response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: razorpayAuthorization(keyId, keySecret),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency,
          receipt: order.order_number,
          notes: {
            sabziOrderId: order.id,
            orderNumber: order.order_number,
          },
        }),
      })
      const payload = (await response.json()) as {
        id?: string
        amount?: number
        currency?: string
        error?: { description?: string }
      }
      if (!response.ok || !payload.id) {
        throw new Error(
          payload.error?.description ?? 'Razorpay could not create a payment order.',
        )
      }
      gatewayOrderId = payload.id
      amountPaise = payload.amount ?? amountPaise
      currency = payload.currency ?? currency

      const { error: updateError } = await admin
        .from('orders')
        .update({
          gateway_provider: 'razorpay',
          gateway_order_id: gatewayOrderId,
          gateway_status: 'created',
          payment_failure_reason: null,
        })
        .eq('id', order.id)
      if (updateError) throw new Error(updateError.message)

      const { error: paymentError } = await admin
        .from('payments')
        .update({
          provider: 'razorpay',
          provider_order_id: gatewayOrderId,
          gateway_status: 'created',
          failure_reason: null,
        })
        .eq('order_id', order.id)
      if (paymentError) throw new Error(paymentError.message)
    }

    return json({
      keyId,
      gatewayOrderId,
      amount: amountPaise,
      currency,
      name: storeName,
      description: `Order ${order.order_number}`,
      prefill: {
        name: order.customer_name,
        contact: order.customer_phone,
      },
    })
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The online payment could not be started.',
      },
      400,
    )
  }
})
