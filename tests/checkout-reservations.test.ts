import assert from 'node:assert/strict'
import { test } from 'node:test'
import mongoose from 'mongoose'
import Order from '../lib/db/models/order.model'
import Product from '../lib/db/models/product.model'
import StockReservation from '../lib/db/models/stock-reservation.model'
import {
  createReservedOrder,
  extendStockReservation,
  pendingCheckout,
  releaseExpiredReservations,
} from '../lib/orders/stock-reservations'
import type { IOrderInput } from '../types'

test('simultaneous retries reuse only a live hold, including extended holds', async (t) => {
  const order = { _id: 'one', createdAt: new Date(0) }
  t.mock.method(Order, 'findOne', async () => order)
  t.mock.method(
    StockReservation,
    'exists',
    async (filter: {
      status: string
      orderId: string
      expiresAt: { $gt: Date }
    }) => {
      assert.equal(filter.status, 'held')
      assert.equal(filter.orderId, 'one')
      assert.ok(filter.expiresAt.$gt instanceof Date)
      return true
    }
  )
  const retry = () => pendingCheckout('user', 'cart')
  assert.deepEqual(await Promise.all([retry(), retry()]), [order, order])
})

test('a payment attempt cannot resurrect an expired hold', async (t) => {
  t.mock.method(
    StockReservation,
    'updateOne',
    async (
      filter: { expiresAt: { $gt: Date } },
      update: { $max: { expiresAt: Date } }
    ) => {
      assert.ok(filter.expiresAt.$gt instanceof Date)
      assert.ok(update.$max.expiresAt > filter.expiresAt.$gt)
      return { matchedCount: 0 }
    }
  )
  await assert.rejects(extendStockReservation('one'), /expired/)
})

test('failed stock check aborts the transaction containing the new order', async (t) => {
  const session = {}
  let inserted = false
  t.mock.method(
    mongoose.connection,
    'transaction',
    async (callback: (session: object) => Promise<unknown>) => callback(session)
  )
  t.mock.method(
    Order,
    'create',
    async (docs: IOrderInput[], options: { session: object }) => {
      assert.equal(options.session, session)
      inserted = true
      return [{ ...docs[0], _id: 'one' }]
    }
  )
  t.mock.method(
    Product,
    'findOneAndUpdate',
    async (
      filter: { isPublished: boolean; countInStock: { $gte: number } },
      _update: unknown,
      options: { session: object }
    ) => {
      assert.equal(options.session, session)
      assert.equal(filter.isPublished, true)
      assert.equal(filter.countInStock.$gte, 1)
      return null
    }
  )
  const order = { items: [{ product: 'item', quantity: 1 }] } as IOrderInput
  await assert.rejects(createReservedOrder(order, 'cart'), /Not enough stock/)
  assert.ok(inserted)
})

test('expiry sweep skips a hold extended between selection and claim', async (t) => {
  t.mock.method(mongoose, 'connect', async () => {
    ;(mongoose.connection as unknown as { name?: string }).name = 'test'
    return mongoose
  })
  const previous = process.env.MONGODB_URI
  process.env.MONGODB_URI = 'mongodb://localhost/test'
  t.after(() => {
    if (previous === undefined) delete process.env.MONGODB_URI
    else process.env.MONGODB_URI = previous
  })
  const query = {
    sort: () => query,
    limit: (size: number) => {
      assert.equal(size, 50)
      return query
    },
    select: () => query,
    lean: async () => [{ _id: 'hold', orderId: 'one' }],
  }
  t.mock.method(StockReservation, 'find', () => query)
  t.mock.method(mongoose.connection, 'startSession', async () => ({
    withTransaction: async (callback: () => Promise<void>) => callback(),
    endSession: async () => {},
  }))
  const claim = t.mock.method(
    StockReservation,
    'findOneAndUpdate',
    async (filter: { status: string; expiresAt: { $lte: Date } }) => {
      assert.equal(filter.status, 'held')
      assert.ok(filter.expiresAt.$lte instanceof Date)
      return null
    }
  )
  assert.equal(await releaseExpiredReservations(), 0)
  assert.equal(claim.mock.callCount(), 1)
  t.mock.method(Order, 'findOne', async () => ({ _id: 'one' }))
  t.mock.method(StockReservation, 'exists', async () => null)
  await assert.rejects(
    pendingCheckout('user', 'cart'),
    /reservation unavailable/
  )
})
