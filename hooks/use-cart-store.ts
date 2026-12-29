import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { Cart, OrderItem, ShippingAddress } from '@/types'
import { resolveCartOwnerAction } from '@/lib/cart-owner'
import {
  calcDeliveryDateAndPrice,
  getAvailableCartItemIds,
} from '@/lib/actions/order.actions'

// explaination in readme

const initialState: Cart = {
  items: [],
  itemsPrice: 0,
  taxPrice: undefined,
  shippingPrice: undefined,
  shippingAddress: undefined,
  totalPrice: 0,
  paymentMethod: undefined,
  deliveryDateIndex: 0, // change it from undefined to 0
}

function sameLine(a: OrderItem, b: OrderItem) {
  if (a.variantId || b.variantId) {
    return a.product === b.product && a.variantId === b.variantId
  }
  return (
    a.product === b.product &&
    a.color === b.color &&
    a.size === b.size
  )
}

// Every mutator reprices the cart through a server action. Two rapid changes
// (e.g. quantity + shipping speed) used to run concurrently and the slower
// response overwrote the newer one, so the cart silently reverted to stale
// prices. Serialize the mutations: each task reads `get()` when it actually
// runs, after the previous one has settled.
let mutationQueue: Promise<unknown> = Promise.resolve()
let generation = 0

function invalidateCart() {
  generation++
  mutationQueue = Promise.resolve()
}

type CartWrite = (change: { cart: Cart }) => void
function enqueue<T = void>(
  set: CartWrite,
  task: (commit: CartWrite) => Promise<T>,
  onReset: () => T
) {
  const current = generation
  const run = mutationQueue.then(async () => {
    if (current !== generation) return onReset()
    const result = await task(change => {
      if (current === generation) set(change)
    })
    return current === generation ? result : onReset()
  })
  mutationQueue = run.catch(() => undefined)
  return run
}

function updateCart(set: CartWrite, task: (commit: CartWrite) => Promise<void>) {
  return enqueue(set, task, () => undefined)
}

interface CartState {
  cart: Cart
  // Signed-in user that owns the persisted cart. Used to stop a shared browser
  // from handing one customer's items, address and phone to the next account.
  ownerId?: string
  addItem: (item: OrderItem, quantity: number) => Promise<string>
  updateItem: (item: OrderItem, quantity: number) => Promise<void>
  removeItem: (item: OrderItem) => Promise<void>
  clearCart: () => void
  setCartOwner: (ownerId?: string) => void
  setShippingAddress: (shippingAddress: ShippingAddress) => Promise<void>
  setPaymentMethod: (paymentMethod: string) => Promise<void>
  setDeliveryDateIndex: (index: number) => Promise<void>
  refreshCart: () => Promise<void>
}

const useCartStore = create(
  persist<CartState>(
    (set, get) => ({
      cart: initialState,
      ownerId: undefined,

      addItem: (item: OrderItem, quantity: number) =>
        enqueue(set, async (commit) => {
          const { items, shippingAddress, deliveryDateIndex } = get().cart

          const existItem = items.find((x) => sameLine(x, item))
          // if item exist with the same variant , existItem ={...item }
          if (existItem) {
            if (existItem.countInStock < quantity + existItem.quantity) {
              throw new Error('Not enough items in stock')
            }
          } else {
            if (item.countInStock < quantity) {
              throw new Error('Not enough items in stock')
            }
          }

          const updatedCartItems = existItem
            ? items.map((x) =>
                sameLine(x, item)
                  ? { ...existItem, quantity: existItem.quantity + quantity }
                  : x
              )
            : [...items, { ...item, quantity }]

          commit({
            cart: {
              ...get().cart,
              ...(await calcDeliveryDateAndPrice({
                items: updatedCartItems,
                shippingAddress,
                deliveryDateIndex,
                paymentMethod: get().cart.paymentMethod,
              })),
            },
          })
          const foundItem = updatedCartItems.find((x) => sameLine(x, item))
          if (!foundItem) {
            throw new Error('Item not found in cart')
          }
          return foundItem.clientId
        }, () => { throw new Error('Cart was reset. Please try again.') }),
      updateItem: (item: OrderItem, quantity: number) =>
        updateCart(set, async (commit) => {
          const { items, shippingAddress, deliveryDateIndex } = get().cart
          const exist = items.find((x) => sameLine(x, item))
          if (!exist) return
          const updatedCartItems = items.map((x) =>
            sameLine(x, item) ? { ...exist, quantity: quantity } : x
          )
          commit({
            cart: {
              ...get().cart,
              ...(await calcDeliveryDateAndPrice({
                items: updatedCartItems,
                shippingAddress,
                deliveryDateIndex,
                paymentMethod: get().cart.paymentMethod,
              })),
            },
          })
        }),
      removeItem: (item: OrderItem) =>
        updateCart(set, async (commit) => {
          const { items, shippingAddress, deliveryDateIndex } = get().cart
          const updatedCartItems = items.filter((x) => !sameLine(x, item))
          commit({
            cart: {
              ...get().cart,
              ...(await calcDeliveryDateAndPrice({
                items: updatedCartItems,
                shippingAddress,
                deliveryDateIndex,
                paymentMethod: get().cart.paymentMethod,
              })),
            },
          })
        }),
      refreshCart: () =>
        updateCart(set, async (commit) => {
          const { items, shippingAddress, deliveryDateIndex, paymentMethod } =
            get().cart
          if (items.length === 0) return
          try {
            // Drop lines whose product/variant was unpublished or deleted before
            // repricing, otherwise a stale persisted cart blocks checkout with
            // "Product is no longer available" forever.
            const available = await getAvailableCartItemIds(items)
            const availableIds = new Set(available)
            const pruned = items.filter((item) =>
              availableIds.has(item.clientId)
            )

            if (pruned.length === 0) {
              commit({ cart: { ...initialState } })
              return
            }

            if (pruned.length !== items.length) {
              commit({ cart: { ...get().cart, items: pruned } })
            }

            commit({
              cart: {
                ...get().cart,
                ...(await calcDeliveryDateAndPrice({
                  items: pruned,
                  shippingAddress,
                  deliveryDateIndex,
                  paymentMethod,
                })),
              },
            })
          } catch (error) {
            // Keep the local cart visible even if the database is unreachable;
            // the next quantity change will surface the error.
            console.error('Unable to refresh cart prices:', error)
          }
        }),
      setCartOwner: (ownerId?: string) => {
        const { ownerId: currentOwner } = get()
        const action = resolveCartOwnerAction(currentOwner, ownerId)
        if (action === 'keep') return
        if (action === 'claim') {
          // Guest -> signed-in keeps the cart: it must survive the sign-in
          // round-trip by design.
          set({ ownerId })
          return
        }
        // A different account, or a signed-in owner disappearing (expired
        // session / sign-out), must not leak the previous cart.
        invalidateCart()
        set({ cart: { ...initialState }, ownerId })
      },
      setShippingAddress: (shippingAddress: ShippingAddress) =>
        updateCart(set, async (commit) => {
          const { items, deliveryDateIndex } = get().cart
          commit({
            cart: {
              ...get().cart,
              shippingAddress,
              ...(await calcDeliveryDateAndPrice({
                items,
                shippingAddress,
                deliveryDateIndex,
                paymentMethod: get().cart.paymentMethod,
              })),
            },
          })
        }),
      setPaymentMethod: (paymentMethod: string) =>
        updateCart(set, async (commit) => {
          const { items, shippingAddress, deliveryDateIndex } = get().cart
          commit({
            cart: {
              ...get().cart,
              paymentMethod,
              ...(await calcDeliveryDateAndPrice({
                items,
                shippingAddress,
                deliveryDateIndex,
                paymentMethod,
              })),
            },
          })
        }),
      setDeliveryDateIndex: (index: number) =>
        updateCart(set, async (commit) => {
          const { items, shippingAddress } = get().cart

          commit({
            cart: {
              ...get().cart,
              ...(await calcDeliveryDateAndPrice({
                items,
                shippingAddress,
                deliveryDateIndex: index,
                paymentMethod: get().cart.paymentMethod,
              })),
            },
          })
        }),
      clearCart: () => {
        invalidateCart()
        set({ cart: initialState, ownerId: undefined })
      },
    }),

    {
      name: 'EV-cart',
    }
  )
)
export default useCartStore
