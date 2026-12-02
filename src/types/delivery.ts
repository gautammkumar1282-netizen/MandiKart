export type PayModel = 'per_delivery' | 'fixed_salary' | 'commission'

export interface DeliveryEmployee {
  id: string
  name: string
  phone: string
  email: string
  vehicle: string
  isActive: boolean
  isOnDuty: boolean
  payModel: PayModel
  payRate: number
  joinedAt: string
}

export interface PayModelDetails {
  label: string
  description: string
  unit: string
}

export interface EmployeeInput {
  name: string
  phone: string
  email: string
  vehicle: string
  isActive: boolean
  isOnDuty: boolean
  payModel: PayModel
  payRate: number
  password?: string
}
