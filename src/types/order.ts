import type { ProductUnit } from './catalog'

export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'packed'
  | 'assigned'
  | 'picked_up'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'

export type PaymentMethod = 'cod' | 'upi' | 'razorpay'

export type PaymentStatus = 'pending' | 'paid' | 'refund_pending' | 'refunded'

export type GatewayStatus = 'created' | 'captured' | 'failed' | 'cancelled'

export interface RiderLocation {
  latitude: number
  longitude: number
  accuracyM?: number
  updatedAt: string
}

export interface OrderItem {
  productId: string
  name: string
  hindiName: string
  image: string
  unit: ProductUnit
  unitLabel: string
  price: number
  quantity: number
  lineTotal: number
  unitCost: number
}

export interface OrderAddress {
  label: string
  contactName: string
  phone: string
  line1: string
  line2?: string
  landmark?: string
  city: string
  pincode: string
  latitude?: number
  longitude?: number
}

export interface OrderTimelineEntry {
  status: OrderStatus
  at: string
  note: string
  actor: 'customer' | 'admin' | 'delivery' | 'system'
}

export interface Order {
  id: string
  orderNumber: string
  customerId: string
  customerName: string
  customerPhone: string
  address: OrderAddress
  items: OrderItem[]
  subtotal: number
  deliveryFee: number
  total: number
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  status: OrderStatus
  assignedTo?: string
  upiReference?: string
  customerNote?: string
  otp?: string
  gatewayProvider?: string
  gatewayOrderId?: string
  gatewayPaymentId?: string
  gatewayStatus?: GatewayStatus
  paymentFailureReason?: string
  riderLocation?: RiderLocation
  createdAt: string
  updatedAt: string
  timeline: OrderTimelineEntry[]
  cancellationReason?: string
}

export interface PlacedOrderInput {
  addressId: string
  items: Array<{ productId: string; quantity: number }>
  paymentMethod: PaymentMethod
  upiReference?: string
  customerNote?: string
}
