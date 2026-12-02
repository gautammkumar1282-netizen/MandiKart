/**
 * Razorpay Checkout loader. The public key id is safe in the browser; the key
 * secret and signature verification live in the `razorpay-create` and
 * `razorpay-verify` Supabase Edge Functions.
 */

export interface RazorpayPaymentResult {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}

export interface RazorpayCheckoutOptions {
  keyId: string
  gatewayOrderId: string
  amount: number
  currency: string
  name: string
  description: string
  prefill?: {
    name?: string
    contact?: string
    email?: string
  }
  notes?: Record<string, string>
}

export type RazorpayCheckoutOutcome =
  | { status: 'success'; payment: RazorpayPaymentResult }
  | { status: 'dismissed' }
  | { status: 'failed'; message: string }

interface RazorpayFailure {
  error?: {
    description?: string
    reason?: string
    code?: string
  }
}

interface RazorpayOptions {
  key: string
  amount: number
  currency: string
  name: string
  description: string
  order_id: string
  prefill?: RazorpayCheckoutOptions['prefill']
  notes?: Record<string, string>
  theme?: { color?: string }
  handler: (response: RazorpayPaymentResult) => void
  modal?: { ondismiss?: () => void; escape?: boolean; backdropclose?: boolean }
}

interface RazorpayInstance {
  open: () => void
  on: (event: string, handler: (response: RazorpayFailure) => void) => void
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance
  }
}

const SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js'
let loader: Promise<boolean> | null = null

export function razorpayKeyId(): string | undefined {
  const key = import.meta.env.VITE_RAZORPAY_KEY_ID?.trim()
  return key || undefined
}

export function isRazorpayConfigured(): boolean {
  return Boolean(razorpayKeyId())
}

export function loadRazorpayCheckout(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false)
  if (window.Razorpay) return Promise.resolve(true)
  if (loader) return loader

  loader = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${SCRIPT_URL}"]`,
    )
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)))
      existing.addEventListener('error', () => resolve(false))
      return
    }
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => resolve(Boolean(window.Razorpay))
    script.onerror = () => resolve(false)
    document.head.appendChild(script)
  })

  return loader
}

export async function openRazorpayCheckout(
  options: RazorpayCheckoutOptions,
): Promise<RazorpayCheckoutOutcome> {
  const loaded = await loadRazorpayCheckout()
  if (!loaded || !window.Razorpay) {
    return {
      status: 'failed',
      message:
        'The payment window could not load. Check your internet connection, or choose cash on delivery.',
    }
  }

  return new Promise<RazorpayCheckoutOutcome>((resolve) => {
    let settled = false
    const finish = (outcome: RazorpayCheckoutOutcome) => {
      if (settled) return
      settled = true
      resolve(outcome)
    }

    const checkout = new window.Razorpay!({
      key: options.keyId,
      amount: options.amount,
      currency: options.currency,
      name: options.name,
      description: options.description,
      order_id: options.gatewayOrderId,
      prefill: options.prefill,
      notes: options.notes,
      theme: { color: '#1d6b3c' },
      handler: (payment) => finish({ status: 'success', payment }),
      modal: {
        ondismiss: () => finish({ status: 'dismissed' }),
        escape: true,
        backdropclose: false,
      },
    })

    checkout.on('payment.failed', (response) => {
      finish({
        status: 'failed',
        message:
          response.error?.description ??
          response.error?.reason ??
          'The payment was declined. No money was taken.',
      })
    })

    checkout.open()
  })
}
