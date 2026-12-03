import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { Button, ScreenLoading } from '../components/ui'
import { useAuth } from './AuthContext'
import * as repo from '../services/supabaseRepository'
import type {
  DeliveryOtpVerification,
  RazorpayCheckoutOrder,
  RazorpayPaymentInput,
  RazorpayVerificationResult,
  WorkspaceData,
} from '../services/supabaseRepository'
import { errorMessage, getSupabase } from '../lib/supabase'
import { pickAutoRider, rankAvailableRiders } from '../lib/assignment'
import type {
  Address,
  AddressInput,
  Customer,
  DeliveryEmployee,
  EmployeeInput,
  Expense,
  ExpenseInput,
  MandiPurchase,
  MandiPurchaseInput,
  Order,
  OrderStatus,
  PlacedOrderInput,
  Product,
  ProductInput,
  RiderLocation,
  StockMovement,
  StoreSettings,
} from '../types'

/**
 * Tables watched by the live connection. Every workspace screen reads from the
 * same snapshot, so one broadcast refreshes orders, stock, expenses, signups and
 * store settings together.
 */
const REALTIME_TABLES = [
  'orders',
  'order_items',
  'order_events',
  'profiles',
  'addresses',
  'products',
  'categories',
  'store_settings',
  'expenses',
  'delivery_employees',
  'delivery_compensation',
  'delivery_locations',
  'mandi_purchases',
  'mandi_purchase_items',
  'inventory_movements',
] as const

interface DataContextValue {
  isLive: boolean
  categories: WorkspaceData['categories']
  products: Product[]
  customers: Customer[]
  employees: DeliveryEmployee[]
  addresses: Address[]
  orders: Order[]
  mandiPurchases: MandiPurchase[]
  expenses: Expense[]
  stockMovements: StockMovement[]
  settings: StoreSettings
  saveProduct: (input: ProductInput, id?: string) => Promise<Product>
  setProductAvailability: (id: string, available: boolean) => Promise<void>
  archiveProduct: (id: string, archived: boolean) => Promise<void>
  adjustStock: (productId: string, delta: number, note: string) => Promise<void>
  recordStockMovement: (
    productId: string,
    delta: number,
    type: 'adjustment' | 'spoilage' | 'return',
    note: string,
  ) => Promise<void>
  recordMandiPurchase: (input: MandiPurchaseInput) => Promise<MandiPurchase>
  saveExpense: (input: ExpenseInput) => Promise<void>
  deleteExpense: (id: string) => Promise<void>
  placeOrder: (input: PlacedOrderInput) => Promise<Order>
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<void>
  cancelOrder: (
    orderId: string,
    reason: string,
    actor: 'customer' | 'admin',
  ) => Promise<void>
  assignOrder: (orderId: string, employeeId: string) => Promise<void>
  autoAssignOrder: (orderId: string) => Promise<DeliveryEmployee>
  autoAssignPackedOrders: () => Promise<Array<{ order: Order; rider: DeliveryEmployee }>>
  markPayment: (orderId: string, status: 'paid' | 'refunded') => Promise<void>
  confirmPickup: (orderId: string, employeeId: string) => Promise<void>
  startDelivery: (orderId: string, employeeId: string) => Promise<void>
  completeDelivery: (
    orderId: string,
    employeeId: string,
    otp: string,
    codCollected: boolean,
  ) => Promise<void>
  saveEmployee: (input: EmployeeInput, id?: string) => Promise<DeliveryEmployee>
  toggleEmployeeDuty: (id: string) => Promise<void>
  saveSettings: (patch: Partial<StoreSettings>) => Promise<void>
  addAddress: (customerId: string, input: AddressInput) => Promise<Address>
  updateAddress: (id: string, input: AddressInput) => Promise<void>
  deleteAddress: (id: string) => Promise<void>
  setDefaultAddress: (customerId: string, addressId: string) => Promise<void>
  refreshWorkspace: () => Promise<WorkspaceData>
  startOnlinePayment: (orderId: string) => Promise<RazorpayCheckoutOrder>
  confirmOnlinePayment: (input: RazorpayPaymentInput) => Promise<RazorpayVerificationResult>
  getOrderOtp: (orderId: string) => Promise<string>
  verifyOrderOtp: (orderId: string, otp: string) => Promise<DeliveryOtpVerification>
  shareDeliveryLocation: (
    orderId: string,
    latitude: number,
    longitude: number,
    accuracyM?: number,
  ) => Promise<void>
  fetchRiderLocation: (orderId: string) => Promise<RiderLocation | null>
  resetOrderOtp: (orderId: string) => Promise<void>
}

const DataContext = createContext<DataContextValue | null>(null)

export function DataProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const [database, setDatabase] = useState<WorkspaceData | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [isLive, setIsLive] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setDatabase(null)
      setLoadError(null)
      try {
        const loaded = await repo.loadWorkspace(session)
        if (!cancelled) setDatabase(loaded)
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            errorMessage(
              error,
              'The store data could not be loaded. Check the Supabase migrations and seed.',
            ),
          )
        }
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [session, attempt])

  const refresh = useCallback(async (): Promise<WorkspaceData> => {
    const loaded = await repo.loadWorkspace(session)
    setDatabase(loaded)
    return loaded
  }, [session])

  // Live workspace: any change made by the owner, a rider or a customer reloads
  // the shared snapshot once, so expenses, stock, orders and new signups appear
  // without pressing refresh.
  useEffect(() => {
    const supabase = getSupabase()
    if (!supabase) return

    let active = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const channel = supabase.channel(`mandikart-workspace-${session?.userId ?? 'guest'}`)

    function scheduleRefresh() {
      if (!active) return
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = undefined
        void refresh().catch(() => {})
      }, 500)
    }

    for (const table of REALTIME_TABLES) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, scheduleRefresh)
    }

    channel.subscribe((status) => {
      if (active) setIsLive(status === 'SUBSCRIBED')
    })

    return () => {
      active = false
      if (timer) clearTimeout(timer)
      setIsLive(false)
      void supabase.removeChannel(channel)
    }
  }, [session, refresh])

  const saveProduct = useCallback(
    async (input: ProductInput, id?: string) => {
      const productId = await repo.saveProduct(input, id)
      const loaded = await refresh()
      const product = loaded.products.find((entry) => entry.id === productId)
      if (!product) throw new Error('The saved product could not be reloaded.')
      return product
    },
    [refresh],
  )

  const setProductAvailability = useCallback(
    async (id: string, available: boolean) => {
      await repo.setProductAvailability(id, available)
      await refresh()
    },
    [refresh],
  )

  const archiveProduct = useCallback(
    async (id: string, archived: boolean) => {
      await repo.archiveProduct(id, archived)
      await refresh()
    },
    [refresh],
  )

  const adjustStock = useCallback(
    async (productId: string, delta: number, note: string) => {
      await repo.adjustStock(productId, delta, note)
      await refresh()
    },
    [refresh],
  )

  const recordStockMovement = useCallback(
    async (
      productId: string,
      delta: number,
      type: 'adjustment' | 'spoilage' | 'return',
      note: string,
    ) => {
      await repo.recordStockMovement(productId, delta, type, note)
      await refresh()
    },
    [refresh],
  )

  const recordMandiPurchase = useCallback(
    async (input: MandiPurchaseInput) => {
      const purchaseId = await repo.recordMandiPurchase(input)
      const loaded = await refresh()
      const purchase = loaded.mandiPurchases.find((entry) => entry.id === purchaseId)
      if (!purchase) throw new Error('The saved mandi purchase could not be reloaded.')
      return purchase
    },
    [refresh],
  )

  const saveExpense = useCallback(
    async (input: ExpenseInput) => {
      await repo.saveExpense(input)
      await refresh()
    },
    [refresh],
  )

  const deleteExpense = useCallback(
    async (id: string) => {
      await repo.deleteExpense(id)
      await refresh()
    },
    [refresh],
  )

  const placeOrder = useCallback(
    async (input: PlacedOrderInput) => {
      const orderId = await repo.placeOrder(input)
      const loaded = await refresh()
      const order = loaded.orders.find((entry) => entry.id === orderId)
      if (!order) throw new Error('The placed order could not be reloaded.')
      return order
    },
    [refresh],
  )

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus) => {
      await repo.updateOrderStatus(orderId, status)
      await refresh()
    },
    [refresh],
  )

  const cancelOrder = useCallback(
    async (orderId: string, reason: string, _actor: 'customer' | 'admin') => {
      void _actor
      await repo.cancelOrder(orderId, reason)
      await refresh()
    },
    [refresh],
  )

  const assignOrder = useCallback(
    async (orderId: string, employeeId: string) => {
      await repo.assignOrder(orderId, employeeId)
      await refresh()
    },
    [refresh],
  )

  const autoAssignOrder = useCallback(
    async (orderId: string) => {
      if (!database) throw new Error('The workspace is still loading.')
      const order = database.orders.find((entry) => entry.id === orderId)
      if (!order) throw new Error('Order not found.')
      const rider = pickAutoRider(database.employees, database.orders, {
        ignoreOrderId: orderId,
        // A manual auto-assign is meant to change the rider, so skip the person
        // already attached to the order. Initial assignment has no rider to skip.
        excludeEmployeeId: order.assignedTo,
      })
      if (!rider) {
        throw new Error(
          order.assignedTo
            ? 'No other on-duty rider is available. Mark a rider on duty in Employees.'
            : 'No on-duty rider is available. Mark a rider on duty in Employees.',
        )
      }
      await repo.assignOrder(orderId, rider.id)
      await refresh()
      return rider
    },
    [database, refresh],
  )

  const autoAssignPackedOrders = useCallback(async () => {
    if (!database) throw new Error('The workspace is still loading.')
    const packed = database.orders.filter((order) => order.status === 'packed')
    if (!packed.length) throw new Error('No packed orders are waiting for a rider.')
    if (!rankAvailableRiders(database.employees, database.orders).length) {
      throw new Error('No on-duty rider is available. Mark a rider on duty in Employees.')
    }

    const simulated = [...database.orders]
    const assigned: Array<{ order: Order; rider: DeliveryEmployee }> = []
    for (const order of packed) {
      const rider = pickAutoRider(database.employees, simulated, { ignoreOrderId: order.id })
      if (!rider) break
      await repo.assignOrder(order.id, rider.id)
      simulated.push({ ...order, status: 'assigned', assignedTo: rider.id })
      assigned.push({ order, rider })
    }
    await refresh()
    return assigned
  }, [database, refresh])

  const markPayment = useCallback(
    async (orderId: string, status: 'paid' | 'refunded') => {
      await repo.markPayment(orderId, status)
      await refresh()
    },
    [refresh],
  )

  const confirmPickup = useCallback(
    async (orderId: string, _employeeId: string) => {
      void _employeeId
      await repo.confirmPickup(orderId)
      await refresh()
    },
    [refresh],
  )

  const startDelivery = useCallback(
    async (orderId: string, _employeeId: string) => {
      void _employeeId
      await repo.startDelivery(orderId)
      await refresh()
    },
    [refresh],
  )

  const completeDelivery = useCallback(
    async (orderId: string, _employeeId: string, otp: string, codCollected: boolean) => {
      void _employeeId
      await repo.completeDelivery(orderId, otp, codCollected)
      await refresh()
    },
    [refresh],
  )

  const saveEmployee = useCallback(
    async (input: EmployeeInput, id?: string) => {
      const employeeId = await repo.saveEmployee({ ...input, id })
      const loaded = await refresh()
      const employee = loaded.employees.find((entry) => entry.id === employeeId)
      if (!employee) throw new Error('The saved employee could not be reloaded.')
      return employee
    },
    [refresh],
  )

  const toggleEmployeeDuty = useCallback(
    async (id: string) => {
      const employee = database?.employees.find((entry) => entry.id === id)
      if (!employee) throw new Error('Delivery employee not found.')
      await repo.setEmployeeDuty(id, !employee.isOnDuty)
      await refresh()
    },
    [database?.employees, refresh],
  )

  const saveSettings = useCallback(
    async (patch: Partial<StoreSettings>) => {
      await repo.saveSettings(patch)
      await refresh()
    },
    [refresh],
  )

  const addAddress = useCallback(
    async (customerId: string, input: AddressInput) => {
      const addressId = await repo.addAddress(customerId, input)
      const loaded = await refresh()
      const address = loaded.addresses.find((entry) => entry.id === addressId)
      if (!address) throw new Error('The saved address could not be reloaded.')
      return address
    },
    [refresh],
  )

  const updateAddress = useCallback(
    async (id: string, input: AddressInput) => {
      await repo.updateAddress(id, input)
      await refresh()
    },
    [refresh],
  )

  const deleteAddress = useCallback(
    async (id: string) => {
      await repo.deleteAddress(id)
      await refresh()
    },
    [refresh],
  )

  const setDefaultAddress = useCallback(
    async (_customerId: string, addressId: string) => {
      await repo.setDefaultAddress(addressId)
      await refresh()
    },
    [refresh],
  )

  const refreshWorkspace = useCallback(async () => refresh(), [refresh])

  const startOnlinePayment = useCallback(
    async (orderId: string) => repo.createRazorpayOrder(orderId),
    [],
  )

  const confirmOnlinePayment = useCallback(
    async (input: RazorpayPaymentInput) => {
      const result = await repo.verifyRazorpayPayment(input)
      await refresh()
      return result
    },
    [refresh],
  )

  const getOrderOtp = useCallback(
    async (orderId: string) => repo.getDeliveryOtp(orderId),
    [],
  )

  const verifyOrderOtp = useCallback(
    async (orderId: string, otp: string) => repo.verifyDeliveryOtp(orderId, otp),
    [],
  )

  const shareDeliveryLocation = useCallback(
    async (orderId: string, latitude: number, longitude: number, accuracyM?: number) => {
      await repo.updateDeliveryLocation(orderId, latitude, longitude, accuracyM)
    },
    [],
  )

  const fetchRiderLocation = useCallback(
    async (orderId: string) => repo.fetchDeliveryLocation(orderId),
    [],
  )

  const resetOrderOtp = useCallback(
    async (orderId: string) => {
      await repo.resetDeliveryOtp(orderId)
      await refresh()
    },
    [refresh],
  )

  const value = useMemo<DataContextValue | null>(() => {
    if (!database) return null
    return {
      isLive,
      categories: database.categories,
      products: database.products,
      customers: database.customers,
      employees: database.employees,
      addresses: database.addresses,
      orders: database.orders,
      mandiPurchases: database.mandiPurchases,
      expenses: database.expenses,
      stockMovements: database.stockMovements,
      settings: database.settings,
      saveProduct,
      setProductAvailability,
      archiveProduct,
      adjustStock,
      recordStockMovement,
      recordMandiPurchase,
      saveExpense,
      deleteExpense,
      placeOrder,
      updateOrderStatus,
      cancelOrder,
      assignOrder,
      autoAssignOrder,
      autoAssignPackedOrders,
      markPayment,
      confirmPickup,
      startDelivery,
      completeDelivery,
      saveEmployee,
      toggleEmployeeDuty,
      saveSettings,
      addAddress,
      updateAddress,
      deleteAddress,
      setDefaultAddress,
      refreshWorkspace,
      startOnlinePayment,
      confirmOnlinePayment,
      getOrderOtp,
      verifyOrderOtp,
      shareDeliveryLocation,
      fetchRiderLocation,
      resetOrderOtp,
    }
  }, [
    database,
    isLive,
    saveProduct,
    setProductAvailability,
    archiveProduct,
    adjustStock,
    recordStockMovement,
    recordMandiPurchase,
    saveExpense,
    deleteExpense,
    placeOrder,
    updateOrderStatus,
    cancelOrder,
    assignOrder,
    autoAssignOrder,
    autoAssignPackedOrders,
    markPayment,
    confirmPickup,
    startDelivery,
    completeDelivery,
    saveEmployee,
    toggleEmployeeDuty,
    saveSettings,
    addAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
    refreshWorkspace,
    startOnlinePayment,
    confirmOnlinePayment,
    getOrderOtp,
    verifyOrderOtp,
    shareDeliveryLocation,
    fetchRiderLocation,
    resetOrderOtp,
  ])

  if (loadError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-xl font-bold text-ink">Store data could not load</h1>
        <p className="max-w-xl text-sm text-muted">{loadError}</p>
        <p className="max-w-xl text-xs text-muted">
          Apply the files in <span className="font-mono">supabase/migrations</span>, run{' '}
          <span className="font-mono">supabase/seed.sql</span>, and confirm the frontend environment
          variables are set.
        </p>
        <Button
          onClick={() => {
            setLoadError(null)
            setAttempt((value) => value + 1)
          }}
        >
          Try again
        </Button>
      </div>
    )
  }

  if (!value) return <ScreenLoading />

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData(): DataContextValue {
  const context = useContext(DataContext)
  if (!context) throw new Error('useData must be used inside DataProvider')
  return context
}
