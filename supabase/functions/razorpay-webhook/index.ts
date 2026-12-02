import { createClient } from 'npm:@supabase/supabase-js@2'
import { hmacSha256Hex, json, requireEnv, safeEqual } from '../_shared/razorpay.ts'

interface RazorpayWebhookPayment {
  id?: string
  order_id?: string
  status?: string
  amount?: number
  currency?: string
  error_description?: string
}

interface RazorpayWebhookPayload {
  event?: string
  payload?: {
    payment?: { entity?: RazorpayWebhookPayment }
    order?: { entity?: { id?: string } }
  }
}

/**
 * Razorpay webhook. It is the safety net for the browser flow: if the customer
 * closes the checkout tab after paying, Razorpay still tells us the payment
 * succeeded.
 *
 * The signature is checked against the RAW request body, so the body must not
 * be parsed before verification. `apply_gateway_payment` is idempotent, and
 * this handler returns 200 for duplicates so Razorpay stops retrying.
 *
 * Deploy with `verify_jwt = false` (Razorpay signs with its own secret).
 */
Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)

  try {
    const url = requireEnv('SUPABASE_URL')
    const serviceKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY')
    const webhookSecret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET') ?? ''
    if (!webhookSecret) {
      return json({ error: 'The webhook secret is not configured.' }, 503)
    }

    const signature = req.headers.get('x-razorpay-signature') ?? ''
    if (!signature) return json({ error: 'Missing webhook signature.' }, 401)

    const rawBody = await req.text()
    const expected = await hmacSha256Hex(webhookSecret, rawBody)
    if (!safeEqual(expected, signature)) {
      return json({ error: 'Invalid webhook signature.' }, 401)
    }

    const payload = JSON.parse(rawBody) as RazorpayWebhookPayload
    const event = payload.event ?? ''
    const payment = payload.payload?.payment?.entity
    const gatewayOrderId =
      payment?.order_id ?? payload.payload?.order?.entity?.id ?? ''

    if (!gatewayOrderId) {
      // Not an order-linked payment event; acknowledge so Razorpay does not retry.
      return json({ received: true, ignored: true })
    }

    const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

    const { data: order, error: orderError } = await admin
      .from('orders')
      .select('id,payment_status,gateway_order_id')
      .eq('gateway_order_id', gatewayOrderId)
      .maybeSingle()
    if (orderError) throw new Error(orderError.message)
    if (!order) {
      return json({ received: true, ignored: true })
    }

    if (event === 'payment.failed') {
      const { error } = await admin.rpc('apply_gateway_payment', {
        p_order_id: order.id,
        p_provider: 'razorpay',
        p_provider_order_id: gatewayOrderId,
        p_provider_payment_id: payment?.id ?? null,
        p_provider_signature: null,
        p_status: 'failed',
        p_failure_reason:
          payment?.error_description ?? 'The Razorpay payment failed.',
      })
      if (error) throw new Error(error.message)
      return json({ received: true })
    }

    if (event === 'payment.captured' || event === 'order.paid') {
      // Webhook events do not carry the checkout signature, so store a null
      // proof value. The payment id and order id are enough for reconciliation.
      const { error } = await admin.rpc('apply_gateway_payment', {
        p_order_id: order.id,
        p_provider: 'razorpay',
        p_provider_order_id: gatewayOrderId,
        p_provider_payment_id: payment?.id ?? null,
        p_provider_signature: null,
        p_status: 'paid',
        p_failure_reason: null,
      })
      if (error) throw new Error(error.message)
      return json({ received: true })
    }

    return json({ received: true, ignored: true })
  } catch (error) {
    return json(
      {
        error:
          error instanceof Error ? error.message : 'The webhook could not be processed.',
      },
      400,
    )
  }
})
