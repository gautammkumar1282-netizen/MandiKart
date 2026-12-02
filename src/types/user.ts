export type UserRole = 'customer' | 'admin' | 'delivery'

export interface Customer {
  id: string
  name: string
  phone: string
  email?: string
  createdAt: string
  isActive: boolean
}

export interface AuthSession {
  userId: string
  role: UserRole
  name: string
  phone: string
  email?: string
}

export interface Address {
  id: string
  customerId: string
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
  geocodedAt?: string
  isDefault: boolean
}

export interface AddressInput {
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
  isDefault: boolean
}
