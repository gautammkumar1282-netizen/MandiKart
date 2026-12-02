import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  corsHeaders,
  hmacSha256Hex,
  json,
  razorpayAuthorization,
  requireEnv,
  safeEqual,
} from '../_shared/razorpay.ts'

interface RazorpayPayment {
  id?: string
  order_id?: string
  amount?: number
  currency?: string
  status?: string
  error?: { description?: string }
}

/**
 * Verifies a Razorpay Checkout response with the key secret AND the Razorpay
 * Payments API, captures an authorised payment if needed, then records it with
 * the service-role-only `apply_gateway_payment` RPC.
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
      return json({ error: 'Online payments are not configured.' }, 503)
    }

    const authorization = req.headers.get('Authorization')
    if (!authorization) return json({ error: 'Authentication is required.' }, 401)
    const token = authorization.replace(/^Bearer\s+/i, '')
    const caller = createClient(url, anonKey, { auth: { persistSession: false } })
    const { data: userData, error: userError } = await caller.auth.getUser(token)
    if (userError || !userData.user) return json({ error: 'Invalid session.' }, 401)

    const body = (await req.json()) as Record<string, unknown>
    const orderId = typeof body.orderId === 'string' ? body.orderId : ''
    const razorpayOrderId =
      typeof body.razorpayOrderId === 'string' ? body.razorpayOrderId : ''
    const razorpayPaymentId =
      typeof body.razorpayPaymentId === 'string' ? body.razorpayPaymentId : ''
    const razorpaySignature =
      typeof body.razorpaySignature === 'string' ? body.razorpaySignature : ''
    if (!orderId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return json({ error: 'The payment response is incomplete.' }, 400)
    }

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } })
    const { data: order, error: orderError } = await admin
      .from('orders')
      .select(
        'id,order_number,customer_id,total,payment_method,payment_status,status,gateway_order_id',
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
    if (order.gateway_order_id && order.gateway_order_id !== razorpayOrderId) {
      return json({ error: 'The payment does not match this order.' }, 400)
    }
    if (order.payment_status === 'paid') {
      return json({ status: 'paid', orderId, paymentId: razorpayPaymentId })
    }

    const expected = await hmacSha256Hex(
      keySecret,
      `${razorpayOrderId}|${razorpayPaymentId}`,
    )
    if (!safeEqual(expected, razorpaySignature)) {
      return json({ error: 'The payment signature is invalid.' }, 400)
    }

    // Signature proves Razorpay signed this pair. Fetching the payment as well
    // proves the amount, order and capture state rather than trusting the
    // browser's callback payload.
    const authHeader = razorpayAuthorization(keyId, keySecret)
    const paymentResponse = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`,
      { headers: { Authorization: authHeader } },
    )
    const payment = (await paymentResponse.json()) as RazorpayPayment
    if (!paymentResponse.ok || !payment.id) {
      return json(
        { error: payment.error?.description ?? 'Razorpay could not find this payment.' },
        400,
      )
    }
    if (payment.order_id !== razorpayOrderId) {
      return json({ error: 'The payment belongs to a different Razorpay order.' }, 400)
    }
    const expectedPaise = Math.round(Number(order.total) * 100)
    if (payment.amount !== expectedPaise) {
      return json({ error: 'The paid amount does not match the order total.' }, 400)
    }

    let paymentStatus = payment.status
    if (paymentStatus === 'authorized') {
      const captureResponse = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}/capture`,
        {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: expectedPaise,
            currency: payment.currency ?? 'INR',
          }),
        },
      )
      const captured = (await captureResponse.json()) as RazorpayPayment
      if (!captureResponse.ok) {
        return json(
          {
            error:
              captured.error?.description ??
              'The payment was authorised but could not be captured.',
          },
          502,
        )
      }
      paymentStatus = captured.status
    }

    if (paymentStatus !== 'captured') {
      return json(
        {
          error: `The payment is ${paymentStatus ?? 'not complete'}. No money was recorded.`,
        },
        400,
      )
    }

    const { error: applyError } = await admin.rpc('apply_gateway_payment', {
      p_order_id: orderId,
      p_provider: 'razorpay',
      p_provider_order_id: razorpayOrderId,
      p_provider_payment_id: razorpayPaymentId,
      p_provider_signature: razorpaySignature,
      p_status: 'paid',
      p_failure_reason: null,
    })
    if (applyError) throw new Error(applyError.message)

    return json({ status: 'paid', orderId, paymentId: razorpayPaymentId })
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error
            ? error.message
            : 'The online payment could not be verified.',
      },
      400,
    )
  }
})
