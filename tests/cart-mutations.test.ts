import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { OrderItem } from '../types'

test('a reset invalidates in-flight and queued cart writes, but guest claims keep them', async t => {
  const id = require.resolve('../lib/actions/order.actions')
  const previous = require.cache[id]
  let release!: () => void
  const delay = new Promise<void>(resolve => { release = resolve })
  let started!: () => void
  const pending = new Promise<void>(resolve => { started = resolve })
  const actions = {
    calcDeliveryDateAndPrice: async ({ items }: { items: OrderItem[] }) => {
      started()
      await delay
      return { items, totalPrice: 45 }
    },
  }
  require.cache[id] = { loaded: true, exports: actions } as NodeModule
  t.after(() => {
    if (previous) require.cache[id] = previous
    else delete require.cache[id]
  })
  const { default: store } = await import('../hooks/use-cart-store')
  const item = { product: 'a', clientId: 'first', countInStock: 3 } as OrderItem
  const cart = store.getState()
  cart.setCartOwner('buyer')
  const write = cart.addItem(item, 1)
  await pending
  const stale = cart.setPaymentMethod('Cash On Delivery')
  cart.clearCart()
  release()
  const [result] = await Promise.allSettled([write, stale])
  assert.equal(store.getState().cart.items.length, 0)
  assert.equal(store.getState().cart.paymentMethod, undefined)
  assert.equal(result.status, 'rejected')
  const fresh = cart.addItem(item, 1)
  cart.setCartOwner('buyer')
  assert.equal(await fresh, 'first')
  assert.equal(store.getState().cart.items.length, 1)
  const old = cart.addItem(item, 1)
  cart.setCartOwner('another')
  await assert.rejects(old, /cart was reset/i)
  assert.equal(store.getState().cart.items.length, 0)
  assert.equal(store.getState().ownerId, 'another')
})
