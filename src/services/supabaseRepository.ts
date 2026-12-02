import {
  errorMessage,
  functionErrorMessage,
  getSupabase,
} from '../lib/supabase'
import type {
  Address,
  AddressInput,
  AuthSession,
  Category,
  Customer,
  DeliveryEmployee,
  Expense,
  ExpenseInput,
  MandiPurchase,
  MandiPurchaseInput,
  Order,
  OrderStatus,
  PayModel,
  Product,
  ProductInput,
  RiderLocation,
  StockMovement,
  StoreSettings,
} from '../types'

export interface WorkspaceData {
  categories: Category[]
  products: Product[]
  customers: Customer[]
  employees: DeliveryEmployee[]
  addresses: Address[]
  orders: Order[]
  mandiPurchases: MandiPurchase[]
  expenses: Expense[]
  stockMovements: StockMovement[]
  settings: StoreSettings
}

interface SettingsRow {
  store_name: string
  tagline: string
  phone: string
  email: string
  address: string
  city: string
  latitude: number | null
  longitude: number | null
  opening_hours: string
  upi_id: string
  is_accepting_orders: boolean
  delivery_radius_km: number
  delivery_fee: number
  free_delivery_threshold: number
  serviceable_pincodes: string[]
  delivery_estimate: string
}

interface ProfileRow {
  id: string
  role: 'customer' | 'admin' | 'delivery'
  full_name: string
  phone: string | null
  email: string | null
  is_active: boolean
  created_at: string
}

interface CategoryRow {
  id: string
  slug: string
  name: string
  hindi_name: string
  description: string
  image: string
  accent: string
}

interface ProductRow {
  id: string
  slug: string
  name: string
  hindi_name: string
  category_id: string
  description: string
  image: string
  price: number
  mrp: number | null
  unit: Product['unit']
  unit_label: string
  step: number
  min_order_qty: number
  stock_qty: number
  low_stock_threshold: number
  avg_cost: number
  is_available: boolean
  is_featured: boolean
  is_archived: boolean
  origin: string
  storage_tip: string
  created_at: string
  updated_at: string
}

interface AddressRow {
  id: string
  customer_id: string
  label: string
  contact_name: string
  phone: string
  line1: string
  line2: string | null
  landmark: string | null
  city: string
  pincode: string
  latitude: number | null
  longitude: number | null
  geocoded_at: string | null
  is_default: boolean
}

interface OrderRow {
  id: string
  order_number: string
  customer_id: string
  customer_name: string
  customer_phone: string
  address_snapshot: Order['address']
  subtotal: number
  delivery_fee: number
  total: number
  payment_method: Order['paymentMethod']
  payment_status: Order['paymentStatus']
  status: OrderStatus
  assigned_employee_id: string | null
  upi_reference: string | null
  customer_note: string | null
  gateway_provider: string | null
  gateway_order_id: string | null
  gateway_payment_id: string | null
  gateway_status: string | null
  payment_failure_reason: string | null
  cancellation_reason: string | null
  created_at: string
  updated_at: string
}

interface DeliveryLocationRow {
  order_id: string
  latitude: number
  longitude: number
  accuracy_m: number | null
  updated_at: string
}

interface OrderItemRow {
  order_id: string
  product_id: string
  name: string
  hindi_name: string
  image: string
  unit: Product['unit']
  unit_label: string
  unit_price: number
  quantity: number
  line_total: number
  unit_cost: number
}

interface OrderEventRow {
  order_id: string
  status: OrderStatus
  note: string
  actor: 'customer' | 'admin' | 'delivery' | 'system'
  created_at: string
}

interface EmployeeRow {
  id: string
  name: string
  phone: string
  vehicle: string
  is_active: boolean
  is_on_duty: boolean
  joined_at: string
}

interface CompensationRow {
  employee_id: string
  pay_model: PayModel
  pay_rate: number
}

interface MandiRow {
  id: string
  supplier: string
  purchase_date: string
  transport_cost: number
  additional_expenses: number
  notes: string
  total_cost: number
  applied_to_inventory: boolean
  client_request_id: string | null
  created_by: string | null
  created_at: string
}

interface MandiItemRow {
  purchase_id: string
  product_id: string
  product_name: string
  quantity: number
  unit_label: string
  unit_cost: number
  line_total: number
  allocated_cost: number
  landed_unit_cost: number
}

interface ExpenseRow {
  id: string
  expense_date: string
  category: Expense['category']
  description: string
  amount: number
  created_at: string
}

interface MovementRow {
  id: string
  product_id: string
  movement_type: StockMovement['type']
  quantity: number
  unit_cost: number
  note: string
  created_at: string
}

function client() {
  const supabase = getSupabase()
  if (!supabase) {
    throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
  }
  return supabase
}

function rows<T>(data: unknown): T[] {
  return (Array.isArray(data) ? data : []) as T[]
}

function checked<T>(result: { data: unknown; error: { message: string } | null }, label: string): T {
  if (result.error) throw new Error(`${label}: ${result.error.message}`)
  return result.data as T
}

function number(value: number | string | null | undefined): number {
  return Number(value ?? 0)
}

function optionalNumber(value: number | string | null | undefined): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function missingColumn(message: string, columns: string[]): boolean {
  const text = message.toLowerCase()
  return columns.some(
    (column) =>
      text.includes(column.toLowerCase()) &&
      (text.includes('column') || text.includes('schema cache')),
  )
}

async function invokeFunction<T>(
  name: string,
  body: Record<string, unknown>,
  fallback: string,
): Promise<T> {
  const { data, error } = await client().functions.invoke(name, { body })
  if (error) throw new Error(await functionErrorMessage(error, fallback))
  if (data && typeof data === 'object' && 'error' in data) {
    throw new Error(String((data as { error: unknown }).error))
  }
  return data as T
}

function optional(value: string | null | undefined): string | undefined {
  return value ?? undefined
}

export async function loadWorkspace(session: AuthSession | null): Promise<WorkspaceData> {
  const supabase = client()
  const authenticated = Boolean(session)

  const empty = { data: [], error: null } as const
  const [settingsResult, categoriesResult, productsResult] = await Promise.all([
    supabase.from('store_settings').select('*').eq('id', true).maybeSingle(),
    supabase
      .from('categories')
      .select('id,slug,name,hindi_name,description,image,accent')
      .eq('is_active', true)
      .order('sort_order'),
    supabase.from('products').select('*').order('name'),
  ])

  const [
    profilesResult,
    addressesResult,
    ordersResult,
    itemsResult,
    eventsResult,
    employeesResult,
    compensationResult,
    otpsResult,
    mandiResult,
    mandiItemsResult,
    expensesResult,
    movementsResult,
  ] = authenticated
    ? await Promise.all([
        supabase
          .from('profiles')
          .select('id,role,full_name,phone,email,is_active,created_at')
          .order('created_at', { ascending: false }),
        supabase.from('addresses').select('*').order('created_at'),
        supabase.from('orders').select('*').order('created_at', { ascending: false }),
        supabase.from('order_items').select('*'),
        supabase
          .from('order_events')
          .select('order_id,status,note,actor,created_at')
          .order('created_at'),
        supabase
          .from('delivery_employees')
          .select('id,name,phone,vehicle,is_active,is_on_duty,joined_at')
          .order('name'),
        supabase.from('delivery_compensation').select('employee_id,pay_model,pay_rate'),
        supabase.from('order_otps').select('order_id,otp_code'),
        supabase.from('mandi_purchases').select('*').order('created_at', { ascending: false }),
        supabase.from('mandi_purchase_items').select('*'),
        supabase.from('expenses').select('*').order('expense_date', { ascending: false }),
        supabase
          .from('inventory_movements')
          .select('id,product_id,movement_type,quantity,unit_cost,note,created_at')
          .order('created_at', { ascending: false }),
      ])
    : [empty, empty, empty, empty, empty, empty, empty, empty, empty, empty, empty, empty]

  if (settingsResult.error) {
    throw new Error(
      `Store settings could not be loaded. Run the Supabase migrations and seed: ${settingsResult.error.message}`,
    )
  }
  const settingsRow = settingsResult.data as SettingsRow | null
  if (!settingsRow) {
    throw new Error('Store settings are missing. Run supabase/seed.sql before opening the app.')
  }

  const settings: StoreSettings = {
    storeName: settingsRow.store_name,
    tagline: settingsRow.tagline,
    phone: settingsRow.phone,
    email: settingsRow.email,
    address: settingsRow.address,
    city: settingsRow.city,
    latitude: optionalNumber(settingsRow.latitude),
    longitude: optionalNumber(settingsRow.longitude),
    openingHours: settingsRow.opening_hours,
    upiId: settingsRow.upi_id,
    isAcceptingOrders: settingsRow.is_accepting_orders,
    deliveryRadiusKm: number(settingsRow.delivery_radius_km),
    deliveryFee: number(settingsRow.delivery_fee),
    freeDeliveryThreshold: number(settingsRow.free_delivery_threshold),
    serviceablePincodes: settingsRow.serviceable_pincodes ?? [],
    deliveryEstimate: settingsRow.delivery_estimate,
  }

  const categories = rows<CategoryRow>(checked(categoriesResult, 'Categories could not be loaded')).map(
    (row): Category => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      hindiName: row.hindi_name,
      description: row.description,
      image: row.image,
      accent: row.accent,
    }),
  )

  const products = rows<ProductRow>(checked(productsResult, 'Products could not be loaded')).map(
    (row): Product => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      hindiName: row.hindi_name,
      categoryId: row.category_id,
      description: row.description,
      image: row.image,
      price: number(row.price),
      mrp: row.mrp === null ? undefined : number(row.mrp),
      unit: row.unit,
      unitLabel: row.unit_label,
      step: number(row.step),
      minOrderQty: number(row.min_order_qty),
      stockQty: number(row.stock_qty),
      lowStockThreshold: number(row.low_stock_threshold),
      avgCost: number(row.avg_cost),
      isAvailable: row.is_available,
      isFeatured: row.is_featured,
      isArchived: row.is_archived,
      origin: row.origin,
      storageTip: row.storage_tip,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }),
  )

  const profiles = rows<ProfileRow>(checked(profilesResult, 'Profiles could not be loaded'))
  const customers = profiles
    .filter((row) => row.role === 'customer')
    .map(
      (row): Customer => ({
        id: row.id,
        name: row.full_name,
        phone: row.phone ?? '',
        email: optional(row.email),
        createdAt: row.created_at,
        isActive: row.is_active,
      }),
    )

  const addresses = rows<AddressRow>(checked(addressesResult, 'Addresses could not be loaded')).map(
    (row): Address => ({
      id: row.id,
      customerId: row.customer_id,
      label: row.label,
      contactName: row.contact_name,
      phone: row.phone,
      line1: row.line1,
      line2: optional(row.line2),
      landmark: optional(row.landmark),
      city: row.city,
      pincode: row.pincode,
      latitude: optionalNumber(row.latitude),
      longitude: optionalNumber(row.longitude),
      geocodedAt: optional(row.geocoded_at),
      isDefault: row.is_default,
    }),
  )

  const emailByProfile = new Map(profiles.map((row) => [row.id, row.email ?? '']))
  const nameByProfile = new Map(profiles.map((row) => [row.id, row.full_name]))
  const compByEmployee = new Map(
    rows<CompensationRow>(
      checked(compensationResult, 'Delivery compensation could not be loaded'),
    ).map((row) => [row.employee_id, row]),
  )
  const employees = rows<EmployeeRow>(checked(employeesResult, 'Employees could not be loaded')).map(
    (row): DeliveryEmployee => {
      const compensation = compByEmployee.get(row.id)
      return {
        id: row.id,
        name: row.name,
        phone: row.phone,
        email: emailByProfile.get(row.id) ?? '',
        vehicle: row.vehicle,
        isActive: row.is_active,
        isOnDuty: row.is_on_duty,
        payModel: compensation?.pay_model ?? 'per_delivery',
        payRate: number(compensation?.pay_rate),
        joinedAt: row.joined_at,
      }
    },
  )

  const itemsByOrder = new Map<string, Order['items']>()
  for (const row of rows<OrderItemRow>(checked(itemsResult, 'Order items could not be loaded'))) {
    const list = itemsByOrder.get(row.order_id) ?? []
    list.push({
      productId: row.product_id,
      name: row.name,
      hindiName: row.hindi_name,
      image: row.image,
      unit: row.unit,
      unitLabel: row.unit_label,
      price: number(row.unit_price),
      quantity: number(row.quantity),
      lineTotal: number(row.line_total),
      unitCost: number(row.unit_cost),
    })
    itemsByOrder.set(row.order_id, list)
  }

  const eventsByOrder = new Map<string, Order['timeline']>()
  for (const row of rows<OrderEventRow>(checked(eventsResult, 'Order timeline could not be loaded'))) {
    const list = eventsByOrder.get(row.order_id) ?? []
    list.push({ status: row.status, at: row.created_at, note: row.note, actor: row.actor })
    eventsByOrder.set(row.order_id, list)
  }

  const otpByOrder = new Map(
    rows<{ order_id: string; otp_code: string }>(
      checked(otpsResult, 'Order OTPs could not be loaded'),
    ).map((row) => [row.order_id, row.otp_code]),
  )

  // Live rider positions are fetched on demand by the tracking map instead of
  // during every workspace load. That keeps optional-map environments free of
  // failing requests on unrelated pages.

  const orders = rows<OrderRow>(checked(ordersResult, 'Orders could not be loaded')).map(
    (row): Order => ({
      id: row.id,
      orderNumber: row.order_number,
      customerId: row.customer_id,
      customerName: row.customer_name,
      customerPhone: row.customer_phone,
      address: row.address_snapshot,
      items: itemsByOrder.get(row.id) ?? [],
      subtotal: number(row.subtotal),
      deliveryFee: number(row.delivery_fee),
      total: number(row.total),
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      status: row.status,
      assignedTo: optional(row.assigned_employee_id),
      upiReference: optional(row.upi_reference),
      customerNote: optional(row.customer_note),
      otp: session?.role === 'customer' ? otpByOrder.get(row.id) : undefined,
      gatewayProvider: optional(row.gateway_provider),
      gatewayOrderId: optional(row.gateway_order_id),
      gatewayPaymentId: optional(row.gateway_payment_id),
      gatewayStatus: row.gateway_status
        ? (row.gateway_status as Order['gatewayStatus'])
        : undefined,
      paymentFailureReason: optional(row.payment_failure_reason),
      riderLocation: undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      timeline: eventsByOrder.get(row.id) ?? [],
      cancellationReason: optional(row.cancellation_reason),
    }),
  )

  const mandiItems = new Map<string, MandiPurchase['items']>()
  for (const row of rows<MandiItemRow>(
    checked(mandiItemsResult, 'Mandi purchase items could not be loaded'),
  )) {
    const list = mandiItems.get(row.purchase_id) ?? []
    list.push({
      productId: row.product_id,
      productName: row.product_name,
      quantity: number(row.quantity),
      unitLabel: row.unit_label,
      unitCost: number(row.unit_cost),
      lineTotal: number(row.line_total),
      allocatedCost: number(row.allocated_cost),
      landedUnitCost: number(row.landed_unit_cost),
    })
    mandiItems.set(row.purchase_id, list)
  }
  const mandiPurchases = rows<MandiRow>(
    checked(mandiResult, 'Mandi purchases could not be loaded'),
  ).map(
    (row): MandiPurchase => ({
      id: row.id,
      supplier: row.supplier,
      date: row.purchase_date,
      items: mandiItems.get(row.id) ?? [],
      transportCost: number(row.transport_cost),
      additionalExpenses: number(row.additional_expenses),
      notes: row.notes,
      totalCost: number(row.total_cost),
      appliedToInventory: row.applied_to_inventory,
      clientRequestId: optional(row.client_request_id),
      createdBy: optional(row.created_by),
      createdByName: row.created_by ? nameByProfile.get(row.created_by) : undefined,
      createdAt: row.created_at,
    }),
  )

  const expenses = rows<ExpenseRow>(
    checked(expensesResult, 'Expenses could not be loaded'),
  ).map(
    (row): Expense => ({
      id: row.id,
      date: row.expense_date,
      category: row.category,
      description: row.description,
      amount: number(row.amount),
      createdAt: row.created_at,
    }),
  )

  const stockMovements = rows<MovementRow>(
    checked(movementsResult, 'Stock movements could not be loaded'),
  ).map(
    (row): StockMovement => ({
      id: row.id,
      productId: row.product_id,
      type: row.movement_type,
      quantity: number(row.quantity),
      unitCost: number(row.unit_cost),
      note: row.note,
      createdAt: row.created_at,
    }),
  )

  return {
    categories,
    products,
    customers,
    employees,
    addresses,
    orders,
    mandiPurchases,
    expenses,
    stockMovements,
    settings,
  }
}

export async function placeOrder(input: {
  addressId: string
  items: Array<{ productId: string; quantity: number }>
  paymentMethod: 'cod' | 'upi' | 'razorpay'
  upiReference?: string
  customerNote?: string
}): Promise<string> {
  const result = await client().rpc('place_order', {
    p_address_id: input.addressId,
    p_items: input.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
    })),
    p_payment_method: input.paymentMethod,
    p_upi_reference: input.upiReference ?? null,
    p_customer_note: input.customerNote ?? null,
  })
  return checked(result, 'The order could not be placed') as string
}

export async function saveProduct(input: ProductInput, id?: string): Promise<string> {
  const result = await client().rpc('admin_save_product', {
    p_product: {
      id: id ?? null,
      name: input.name,
      hindi_name: input.hindiName,
      category_id: input.categoryId,
      description: input.description,
      image: input.image,
      price: input.price,
      mrp: input.mrp ?? null,
      unit: input.unit,
      unit_label: input.unitLabel,
      step: input.step,
      min_order_qty: input.minOrderQty,
      stock_qty: input.stockQty,
      low_stock_threshold: input.lowStockThreshold,
      is_available: input.isAvailable,
      is_featured: input.isFeatured,
      origin: input.origin,
      storage_tip: input.storageTip,
    },
  })
  return checked(result, 'The product could not be saved') as string
}

export async function setProductAvailability(id: string, available: boolean): Promise<void> {
  const result = await client().rpc('admin_set_product_flags', {
    p_product_id: id,
    p_is_available: available,
  })
  checked(result, 'Product availability could not be updated')
}

export async function archiveProduct(id: string, archived: boolean): Promise<void> {
  const result = await client().rpc('admin_set_product_flags', {
    p_product_id: id,
    p_is_archived: archived,
  })
  checked(result, 'Product archive state could not be updated')
}

export async function adjustStock(productId: string, delta: number, note: string): Promise<void> {
  await recordStockMovement(productId, delta, 'adjustment', note)
}

export async function recordStockMovement(
  productId: string,
  delta: number,
  type: 'adjustment' | 'spoilage' | 'return',
  note: string,
): Promise<string> {
  const result = await client().rpc('admin_record_stock_movement', {
    p_product_id: productId,
    p_delta: delta,
    p_movement_type: type,
    p_note: note,
  })
  return checked(result, 'Stock could not be updated') as string
}

export async function recordMandiPurchase(input: MandiPurchaseInput): Promise<string> {
  const result = await client().rpc('admin_record_mandi_purchase', {
    p_supplier: input.supplier,
    p_purchase_date: input.date,
    p_items: input.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
      unit_cost: item.unitCost,
    })),
    p_transport_cost: input.transportCost,
    p_additional_expenses: input.additionalExpenses,
    p_notes: input.notes,
    p_apply_inventory: input.appliedToInventory,
    p_client_request_id: input.clientRequestId ?? null,
  })
  return checked(result, 'The mandi purchase could not be recorded') as string
}

export async function saveExpense(input: ExpenseInput): Promise<void> {
  const result = await client().from('expenses').insert({
    expense_date: input.date,
    category: input.category,
    description: input.description,
    amount: input.amount,
  })
  if (result.error) throw new Error(`The expense could not be saved: ${result.error.message}`)
}

export async function deleteExpense(id: string): Promise<void> {
  const result = await client().from('expenses').delete().eq('id', id)
  if (result.error) throw new Error(`The expense could not be deleted: ${result.error.message}`)
}

export async function updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
  const result = await client().rpc('admin_set_order_status', {
    p_order_id: orderId,
    p_status: status,
  })
  checked(result, 'The order status could not be updated')
}

export async function cancelOrder(orderId: string, reason: string): Promise<void> {
  const result = await client().rpc('cancel_order', {
    p_order_id: orderId,
    p_reason: reason,
  })
  checked(result, 'The order could not be cancelled')
}

export async function assignOrder(orderId: string, employeeId: string): Promise<void> {
  const result = await client().rpc('admin_assign_delivery', {
    p_order_id: orderId,
    p_employee_id: employeeId,
  })
  if (result.error && /only packed or assigned/i.test(result.error.message)) {
    throw new Error(
      'Pre-assigning a rider before packing needs migration 202611300001_preassign_delivery_partner.sql. Apply it in the Supabase SQL editor, then try again.',
    )
  }
  checked(result, 'The delivery could not be assigned')
}

export async function markPayment(
  orderId: string,
  status: 'paid' | 'refunded',
): Promise<void> {
  const result = await client().rpc('admin_mark_payment', {
    p_order_id: orderId,
    p_status: status,
  })
  checked(result, 'The payment could not be updated')
}

export async function confirmPickup(orderId: string): Promise<void> {
  const result = await client().rpc('delivery_confirm_pickup', { p_order_id: orderId })
  checked(result, 'Pickup could not be confirmed')
}

export async function startDelivery(orderId: string): Promise<void> {
  const result = await client().rpc('delivery_start', { p_order_id: orderId })
  checked(result, 'The delivery could not be started')
}

export async function completeDelivery(
  orderId: string,
  otp: string,
  codCollected: boolean,
): Promise<void> {
  const result = await client().rpc('delivery_complete', {
    p_order_id: orderId,
    p_otp: otp,
    p_cod_collected: codCollected,
  })
  checked(result, 'The delivery could not be completed')
}

export interface DeliveryOtpVerification {
  ok: boolean
  code?: 'mismatch' | 'locked' | 'expired' | 'missing' | string
  message?: string
  attemptsRemaining?: number
  token?: string
}

/** Customer-facing OTP. The database only returns it while out for delivery. */
export async function getDeliveryOtp(orderId: string): Promise<string> {
  const result = await client().rpc('get_delivery_otp', { p_order_id: orderId })
  if (result.error) throw new Error(result.error.message)
  if (typeof result.data !== 'string' || !result.data) {
    throw new Error('The delivery OTP is not available yet.')
  }
  return result.data
}

/**
 * Verifies the OTP and commits the failed-attempt counter. A wrong code returns
 * { ok: false } instead of an HTTP error so the rider sees the remaining tries.
 */
export async function verifyDeliveryOtp(
  orderId: string,
  otp: string,
): Promise<DeliveryOtpVerification> {
  const result = await client().rpc('delivery_verify_otp', {
    p_order_id: orderId,
    p_otp: otp,
  })
  if (result.error) throw new Error(result.error.message)
  return result.data as DeliveryOtpVerification
}

export async function resetDeliveryOtp(orderId: string): Promise<void> {
  const result = await client().rpc('admin_reset_delivery_otp', { p_order_id: orderId })
  checked(result, 'The delivery OTP could not be reset')
}

export async function fetchDeliveryLocation(orderId: string): Promise<RiderLocation | null> {
  const result = await client()
    .from('delivery_locations')
    .select('order_id,latitude,longitude,accuracy_m,updated_at')
    .eq('order_id', orderId)
    .maybeSingle()
  if (result.error) return null
  const row = result.data as DeliveryLocationRow | null
  if (!row) return null
  return {
    latitude: number(row.latitude),
    longitude: number(row.longitude),
    accuracyM: optionalNumber(row.accuracy_m),
    updatedAt: row.updated_at,
  }
}

export async function updateDeliveryLocation(
  orderId: string,
  latitude: number,
  longitude: number,
  accuracyM?: number,
): Promise<void> {
  const result = await client().rpc('delivery_update_location', {
    p_order_id: orderId,
    p_latitude: latitude,
    p_longitude: longitude,
    p_accuracy_m: accuracyM ?? null,
  })
  checked(result, 'Your location could not be shared')
}

export interface RazorpayCheckoutOrder {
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
}

export async function createRazorpayOrder(orderId: string): Promise<RazorpayCheckoutOrder> {
  return invokeFunction<RazorpayCheckoutOrder>(
    'razorpay-create',
    { orderId },
    'The online payment could not be started.',
  )
}

export interface RazorpayPaymentInput {
  orderId: string
  razorpayOrderId: string
  razorpayPaymentId: string
  razorpaySignature: string
}

export interface RazorpayVerificationResult {
  status: 'paid'
  orderId: string
  paymentId: string
}

export async function verifyRazorpayPayment(
  input: RazorpayPaymentInput,
): Promise<RazorpayVerificationResult> {
  return invokeFunction<RazorpayVerificationResult>(
    'razorpay-verify',
    input as unknown as Record<string, unknown>,
    'The online payment could not be verified.',
  )
}

export async function saveEmployee(input: {
  id?: string
  name: string
  phone: string
  email: string
  vehicle: string
  isActive: boolean
  isOnDuty: boolean
  payModel: PayModel
  payRate: number
  password?: string
}): Promise<string> {
  const { data, error } = await client().functions.invoke('admin-employee', {
    body: input,
  })
  if (error) {
    throw new Error(await functionErrorMessage(error, 'The delivery employee could not be saved.'))
  }
  if (data && typeof data === 'object' && 'error' in data) {
    throw new Error(String((data as { error: unknown }).error))
  }
  if (data && typeof data === 'object' && 'id' in data && typeof data.id === 'string') {
    return data.id
  }
  throw new Error('The delivery employee was saved but no account id was returned.')
}

export async function setEmployeeDuty(employeeId: string, onDuty: boolean): Promise<void> {
  const result = await client().rpc('set_employee_duty', {
    p_employee_id: employeeId,
    p_is_on_duty: onDuty,
  })
  checked(result, 'Duty status could not be updated')
}

export async function saveSettings(patch: Partial<StoreSettings>): Promise<void> {
  const row: Record<string, unknown> = {}
  if (patch.storeName !== undefined) row.store_name = patch.storeName
  if (patch.tagline !== undefined) row.tagline = patch.tagline
  if (patch.phone !== undefined) row.phone = patch.phone
  if (patch.email !== undefined) row.email = patch.email
  if (patch.address !== undefined) row.address = patch.address
  if (patch.city !== undefined) row.city = patch.city
  if (patch.openingHours !== undefined) row.opening_hours = patch.openingHours
  if (patch.upiId !== undefined) row.upi_id = patch.upiId
  if (patch.isAcceptingOrders !== undefined) row.is_accepting_orders = patch.isAcceptingOrders
  if (patch.deliveryRadiusKm !== undefined) row.delivery_radius_km = patch.deliveryRadiusKm
  if (patch.deliveryFee !== undefined) row.delivery_fee = patch.deliveryFee
  if (patch.freeDeliveryThreshold !== undefined) {
    row.free_delivery_threshold = patch.freeDeliveryThreshold
  }
  if (patch.serviceablePincodes !== undefined) row.serviceable_pincodes = patch.serviceablePincodes
  if (patch.deliveryEstimate !== undefined) row.delivery_estimate = patch.deliveryEstimate
  if (patch.latitude !== undefined) row.latitude = patch.latitude
  if (patch.longitude !== undefined) row.longitude = patch.longitude

  const result = await client().rpc('save_store_settings', { p_patch: row })
  checked(result, 'Store settings could not be saved')
}

export async function addAddress(
  customerId: string,
  input: AddressInput,
): Promise<string> {
  const base = {
    customer_id: customerId,
    label: input.label,
    contact_name: input.contactName,
    phone: input.phone,
    line1: input.line1,
    line2: input.line2 ?? null,
    landmark: input.landmark ?? null,
    city: input.city,
    pincode: input.pincode,
    is_default: input.isDefault,
  }
  const hasCoordinates = input.latitude !== undefined && input.longitude !== undefined
  const insert = (payload: Record<string, unknown>) =>
    client().from('addresses').insert(payload).select('id').single()

  let result = await insert(
    hasCoordinates
      ? {
          ...base,
          latitude: input.latitude,
          longitude: input.longitude,
          geocoded_at: new Date().toISOString(),
        }
      : base,
  )
  if (result.error && hasCoordinates && missingColumn(result.error.message, ['latitude', 'longitude'])) {
    result = await insert(base)
  }
  return (checked(result, 'The address could not be saved') as { id: string }).id
}

export async function updateAddress(id: string, input: AddressInput): Promise<void> {
  const base = {
    label: input.label,
    contact_name: input.contactName,
    phone: input.phone,
    line1: input.line1,
    line2: input.line2 ?? null,
    landmark: input.landmark ?? null,
    city: input.city,
    pincode: input.pincode,
    is_default: input.isDefault,
  }
  const hasCoordinates = input.latitude !== undefined && input.longitude !== undefined
  const update = (payload: Record<string, unknown>) =>
    client().from('addresses').update(payload).eq('id', id)

  let result = await update(
    hasCoordinates
      ? {
          ...base,
          latitude: input.latitude,
          longitude: input.longitude,
          geocoded_at: new Date().toISOString(),
        }
      : base,
  )
  if (result.error && hasCoordinates && missingColumn(result.error.message, ['latitude', 'longitude'])) {
    result = await update(base)
  }
  if (result.error) throw new Error(`The address could not be updated: ${result.error.message}`)
}

export async function deleteAddress(id: string): Promise<void> {
  const result = await client().from('addresses').delete().eq('id', id)
  if (result.error) throw new Error(`The address could not be deleted: ${result.error.message}`)
}

export async function setDefaultAddress(id: string): Promise<void> {
  const result = await client().from('addresses').update({ is_default: true }).eq('id', id)
  if (result.error) throw new Error(`The default address could not be changed: ${result.error.message}`)
}

export async function updateProfile(input: {
  name: string
  phone?: string
  email?: string
}): Promise<void> {
  const supabase = client()
  const { error: authError } = await supabase.auth.updateUser({
    email: input.email,
    data: { full_name: input.name, phone: input.phone },
  })
  if (authError) throw new Error(errorMessage(authError, 'Your profile could not be updated.'))

  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: input.name,
      phone: input.phone?.trim() || null,
      email: input.email?.trim().toLowerCase() || null,
    })
    .eq('id', (await supabase.auth.getUser()).data.user?.id ?? '')
  if (error) throw new Error(`Your profile could not be updated: ${error.message}`)
}
