export interface StoreSettings {
  storeName: string
  tagline: string
  phone: string
  email: string
  address: string
  city: string
  latitude?: number
  longitude?: number
  openingHours: string
  upiId: string
  isAcceptingOrders: boolean
  deliveryRadiusKm: number
  deliveryFee: number
  freeDeliveryThreshold: number
  serviceablePincodes: string[]
  deliveryEstimate: string
}
