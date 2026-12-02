import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useData } from './DataContext'
import { calculateDeliveryFee, amountUntilFreeDelivery } from '../lib/business'
import { fromPaise, lineTotalPaise, lineTotalRupees, sumPaise, toPaise } from '../lib/money'
import { readStorage, writeStorage } from '../lib/storage'
import { roundQuantity } from '../lib/utils'
import type { CartLine, Product } from '../types'

const CART_KEY = 'sabzi.cart.v1'

export interface CartItem {
  product: Product
  quantity: number
  lineTotal: number
}

interface CartContextValue {
  lines: CartLine[]
  items: CartItem[]
  itemCount: number
  subtotal: number
  deliveryFee: number
  total: number
  freeDeliveryGap: number
  getQuantity: (productId: string) => number
  addItem: (productId: string, quantity?: number) => void
  incrementItem: (productId: string) => void
  decrementItem: (productId: string) => void
  setQuantity: (productId: string, quantity: number) => void
  removeItem: (productId: string) => void
  clearCart: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

export function CartProvider({ children }: { children: ReactNode }) {
  const { products, settings } = useData()
  const [lines, setLines] = useState<CartLine[]>(() => readStorage<CartLine[]>(CART_KEY, []))

  useEffect(() => {
    writeStorage(CART_KEY, lines)
  }, [lines])

  const productMap = useMemo(() => new Map(products.map((product) => [product.id, product])), [products])

  const getQuantity = useCallback(
    (productId: string) => lines.find((line) => line.productId === productId)?.quantity ?? 0,
    [lines],
  )

  const addItem = useCallback(
    (productId: string, quantity?: number) => {
      const product = productMap.get(productId)
      if (!product || !product.isAvailable || product.isArchived) return
      const minimum = Math.max(product.step, product.minOrderQty)
      if (product.stockQty < minimum) return
      const requested = quantity ?? minimum
      setLines((current) => {
        const existing = current.find((line) => line.productId === productId)
        const nextQuantity = roundQuantity(
          Math.min(product.stockQty, Math.max(minimum, (existing?.quantity ?? 0) + requested)),
        )
        if (nextQuantity <= 0) return current
        if (existing) {
          return current.map((line) =>
            line.productId === productId ? { ...line, quantity: nextQuantity } : line,
          )
        }
        return [...current, { productId, quantity: nextQuantity }]
      })
    },
    [productMap],
  )

  const incrementItem = useCallback(
    (productId: string) => {
      const product = productMap.get(productId)
      if (!product) return
      addItem(productId, product.step)
    },
    [addItem, productMap],
  )

  const decrementItem = useCallback(
    (productId: string) => {
      const product = productMap.get(productId)
      if (!product) return
      setLines((current) => {
        const existing = current.find((line) => line.productId === productId)
        if (!existing) return current
        const nextQuantity = roundQuantity(existing.quantity - product.step)
        if (nextQuantity < Math.max(product.step, product.minOrderQty)) {
          return current.filter((line) => line.productId !== productId)
        }
        return current.map((line) =>
          line.productId === productId ? { ...line, quantity: nextQuantity } : line,
        )
      })
    },
    [productMap],
  )

  const setQuantity = useCallback(
    (productId: string, quantity: number) => {
      const product = productMap.get(productId)
      if (!product) return
      if (quantity <= 0) {
        setLines((current) => current.filter((line) => line.productId !== productId))
        return
      }
      const minimum = Math.max(product.step, product.minOrderQty)
      if (product.stockQty < minimum) return
      const nextQuantity = roundQuantity(
        Math.min(product.stockQty, Math.max(minimum, quantity)),
      )
      setLines((current) => {
        const exists = current.some((line) => line.productId === productId)
        if (!exists) return [...current, { productId, quantity: nextQuantity }]
        return current.map((line) =>
          line.productId === productId ? { ...line, quantity: nextQuantity } : line,
        )
      })
    },
    [productMap],
  )

  const removeItem = useCallback((productId: string) => {
    setLines((current) => current.filter((line) => line.productId !== productId))
  }, [])

  const clearCart = useCallback(() => setLines([]), [])

  const items = useMemo<CartItem[]>(
    () =>
      lines.flatMap((line) => {
        const product = productMap.get(line.productId)
        if (!product) return []
        return [
          {
            product,
            quantity: line.quantity,
            lineTotal: lineTotalRupees(product.price, line.quantity),
          },
        ]
      }),
    [lines, productMap],
  )

  const subtotal = useMemo(
    () =>
      fromPaise(
        sumPaise(
          items.map((item) => lineTotalPaise(item.product.price, item.quantity)),
        ),
      ),
    [items],
  )
  const deliveryFee = calculateDeliveryFee(subtotal, settings)
  const freeDeliveryGap = amountUntilFreeDelivery(subtotal, settings)

  const value = useMemo<CartContextValue>(
    () => ({
      lines,
      items,
      itemCount: items.length,
      subtotal,
      deliveryFee,
      total: fromPaise(toPaise(subtotal) + toPaise(deliveryFee)),
      freeDeliveryGap,
      getQuantity,
      addItem,
      incrementItem,
      decrementItem,
      setQuantity,
      removeItem,
      clearCart,
    }),
    [
      lines,
      items,
      subtotal,
      deliveryFee,
      freeDeliveryGap,
      getQuantity,
      addItem,
      incrementItem,
      decrementItem,
      setQuantity,
      removeItem,
      clearCart,
    ],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext)
  if (!context) throw new Error('useCart must be used inside CartProvider')
  return context
}
