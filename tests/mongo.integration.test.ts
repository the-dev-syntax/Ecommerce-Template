import assert from 'node:assert/strict'
import { test } from 'node:test'
import mongoose from 'mongoose'
import { connectToDatabase } from '../lib/db'
import Product from '../lib/db/models/product.model'
import Order from '../lib/db/models/order.model'
import Hold from '../lib/db/models/stock-reservation.model'
import { syncCatalogue } from '../lib/inventory/sync-catalogue'
import { ProductInputSchema } from '../lib/validator'
import {
  createReservedOrder,
  pendingCheckout,
  extendStockReservation,
  releaseExpiredReservations,
} from '../lib/orders/stock-reservations'
import type { IOrderInput } from '../types'

const uri = process.env.EV_TEST_MONGODB_URI
function product(slug: string, stock = 5) {
  return ProductInputSchema.parse({
    name: 'Test soap',
    slug,
    category: 'Beauty',
    brand: 'Synthetic',
    description: 'Test soap for integration tests',
    images: ['/images/test.png'],
    price: 115,
    listPrice: 0,
    countInStock: stock,
    isPublished: true,
    avgRating: 0,
    numReviews: 0,
    numSales: 0,
    ratingDistribution: [1, 2, 3, 4, 5].map((rating) => ({ rating, count: 0 })),
    tags: [],
    colors: [],
    sizes: [],
    variants: [
      {
        id: slug,
        sku: slug,
        price: 115,
        listPrice: 0,
        countInStock: stock,
        isDefault: true,
        image: '/images/test.png',
        size: '',
        color: '',
        barcode: '',
        weight: 0,
      },
    ],
  })
}

async function checkout(slug: string, stock = 5) {
  const p = await Product.create(product(slug, stock))
  const user = new mongoose.Types.ObjectId().toString()
  return {
    user,
    items: [
      {
        clientId: slug,
        product: String(p._id),
        variantId: slug,
        sku: slug,
        quantity: 1,
        name: p.name,
        slug,
        image: p.images[0],
        category: p.category,
        price: 115,
        countInStock: stock,
        taxCategory: 'S',
        netPrice: 100,
        vatAmount: 15,
        vatPercent: 15,
      },
    ],
    shippingAddress: {
      fullName: 'Test Buyer',
      street: 'Test Road',
      city: 'Riyadh',
      province: 'Riyadh',
      country: 'SA',
      postalCode: '12345',
      phone: '0500000000',
    },
    expectedDeliveryDate: new Date(),
    paymentMethod: 'Cash On Delivery',
    currency: 'SAR',
    taxRate: 0.15,
    taxInclusive: true,
    itemsPrice: 115,
    shippingPrice: 0,
    taxPrice: 15,
    totalPrice: 115,
  } as IOrderInput
}
async function inventory(slug: string, stock: number, sales = 0) {
  const p = await Product.findOne({ slug }).orFail()
  assert.deepEqual(
    [p.countInStock, p.variants?.[0].countInStock, p.numSales],
    [stock, stock, sales]
  )
}

test('isolated MongoDB replica set', { skip: !uri }, async (t) => {
  assert.ok(
    uri &&
      /^mongodb:\/\/127\.0\.0\.1:\d+\/ev_integration_\d+\?replicaSet=[\w-]+$/.test(
        uri
      ),
    'A disposable local replica set is required'
  )
  process.env.MONGODB_URI = uri
  t.after(async () => {
    await mongoose.disconnect()
  })
  // Only replace outbound adapters. Order, invoice and refund writes use MongoDB.
  let receipts = 0
  function stub(path: string, exports: Record<string, unknown>) {
    const id = require.resolve(path)
    const previous = require.cache[id]
    require.cache[id] = { loaded: true, exports } as NodeModule
    t.after(() => {
      if (previous) require.cache[id] = previous
      else delete require.cache[id]
    })
  }
  stub('../emails', {
    sendPurchaseReceipt: async () => {
      receipts++
    },
    sendReturnConfirmationEmail: async () => {},
    sendPaymentRecoveryEmail: async () => {},
  })
  stub('../lib/zatca/service', { queueZatcaForInvoice: async () => {} })
  const capture = {
    id: 'paypal-capture',
    status: 'COMPLETED',
    amount: { value: '114.99', currency_code: 'SAR' },
  }
  stub('../lib/paypal', { paypal: { getCapture: async () => capture } })
  let stripeOrderId = ''
  let stripeRefunded = 11499
  stub('../lib/payments/stripe', {
    retrieveStripeIntent: async () => ({
      status: 'succeeded',
      amount: 11500,
      currency: 'sar',
      metadata: { orderId: stripeOrderId },
    }),
    listStripeRefunds: async () => ({
      data: [{ id: 'refund-id', status: 'succeeded', amount: stripeRefunded }],
    }),
  })
  const { fulfillOrder } = await import('../lib/orders/fulfill-order')
  const { processOrderReturn, cancelOrderById } =
    await import('../lib/orders/refund-order')
  const { default: Invoice } = await import('../lib/db/models/invoice.model')
  const { default: User } = await import('../lib/db/models/user.model')
  await t.test('retry connection after a refused connection', async () => {
    await assert.rejects(
      connectToDatabase(
        'mongodb://127.0.0.1:1/ev_integration_retry?serverSelectionTimeoutMS=200'
      )
    )
    await connectToDatabase(uri)
    assert.equal(mongoose.connection.name, new URL(uri).pathname.slice(1))
  })
  assert.equal(mongoose.connection.readyState, 1)
  for (const model of Object.values(mongoose.models)) await model.init()
  await t.test(
    'catalogue preview, preservation, rollback and optional unpublishing',
    async () => {
      await Product.create({
        ...product('existing'),
        numSales: 7,
        numReviews: 3,
      })
      await Product.create(product('extra'))
      const products = [
        { ...product('existing', 99), name: 'Updated soap' },
        product('inserted'),
      ]
      const preview = await syncCatalogue(products, true, true)
      assert.deepEqual(preview.unpublish, ['extra'])
      assert.equal(await Product.countDocuments(), 2)
      assert.equal(
        (await Product.findOne({ slug: 'existing' }).orFail()).name,
        'Test soap'
      )
      await assert.rejects(
        syncCatalogue([...products, products[1]], false, true),
        /E11000/
      )
      assert.equal(await Product.countDocuments(), 2)
      assert.equal(
        (await Product.findOne({ slug: 'existing' }).orFail()).name,
        'Test soap'
      )
      await syncCatalogue(products, false, false)
      await inventory('existing', 5, 7)
      const saved = await Product.findOne({ slug: 'existing' }).orFail()
      assert.deepEqual([saved.name, saved.numReviews], ['Updated soap', 3])
      assert.equal(await Product.countDocuments({ isPublished: true }), 3)
      await syncCatalogue(products, false, true)
      assert.equal(
        (await Product.findOne({ slug: 'extra' }).orFail()).isPublished,
        false
      )
    }
  )
  await t.test(
    'unavailable second line rolls back the first and the order',
    async () => {
      const input = await checkout('rollback')
      input.items.push((await checkout('empty', 0)).items[0])
      await assert.rejects(
        createReservedOrder(input, 'rollback'),
        /Not enough stock/
      )
      await inventory('rollback', 5)
      assert.equal(await Order.countDocuments({ user: input.user }), 0)
      assert.equal(await Hold.countDocuments(), 0)
    }
  )
  await t.test(
    'concurrent duplicate checkout, extension and expired hold release',
    async () => {
      const input = await checkout('duplicate')
      const results = await Promise.allSettled(
        [1, 2].map(() => createReservedOrder(input, 'duplicate'))
      )
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
      const order = await pendingCheckout(String(input.user), 'duplicate')
      assert.ok(order)
      const orderId = String(order._id)
      await inventory('duplicate', 4)
      await extendStockReservation(orderId)
      await Hold.updateOne({ orderId }, { $set: { expiresAt: new Date(0) } })
      await assert.rejects(extendStockReservation(orderId), /expired/)
      assert.equal(await pendingCheckout(String(input.user), 'duplicate'), null)
      assert.equal(await releaseExpiredReservations(orderId), 0)
      await inventory('duplicate', 5)
      assert.equal((await Order.findById(orderId).orFail()).isCancelled, true)
    }
  )
  await t.test('only one customer can reserve the last unit', async () => {
    const input = await checkout('last', 1)
    const results = await Promise.allSettled(
      ['first', 'second'].map((key) =>
        createReservedOrder(
          { ...input, user: String(new mongoose.Types.ObjectId()) },
          key
        )
      )
    )
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
    await inventory('last', 0)
  })
  async function reserved(slug: string, shipping = 0) {
    const input = await checkout(slug)
    input.shippingPrice = shipping
    input.totalPrice += shipping
    await User.collection.insertOne({
      _id: new mongoose.Types.ObjectId(String(input.user)),
      name: 'Buyer',
      email: slug + '@example.invalid',
    })
    const order = await createReservedOrder(input, slug)
    return {
      orderId: String(order._id),
      provider: input.paymentMethod,
      paymentId: slug,
      amountPaid: input.totalPrice,
      currency: 'SAR',
    }
  }
  await t.test('payment retries must match the original capture', async () => {
    const pay = await reserved('paid')
    const { orderId } = pay
    await assert.rejects(fulfillOrder({ ...pay, amountPaid: 114.99 }), /amount/)
    await assert.rejects(fulfillOrder({ ...pay, currency: 'USD' }), /currency/)
    await inventory('paid', 4)
    const results = await Promise.all([fulfillOrder(pay), fulfillOrder(pay)])
    assert.equal(results.filter((r) => r.alreadyPaid).length, 1)
    await inventory('paid', 4, 1)
    assert.equal((await Hold.findOne({ orderId }).orFail()).status, 'committed')
    assert.equal(receipts, 1)
    assert.equal(await Invoice.countDocuments({ orderId }), 1)
    const invoice = await Invoice.findOne({ orderId }).orFail()
    assert.deepEqual([invoice.total, invoice.vatAmount], [115, 15])
    await assert.rejects(
      Invoice.updateOne({ orderId }, { $set: { total: 0 } }),
      /immutable/
    )
    await assert.rejects(fulfillOrder({ ...pay, amountPaid: 114.99 }), /amount/)
    await assert.rejects(fulfillOrder({ ...pay, currency: 'USD' }), /currency/)
    await assert.rejects(fulfillOrder({ ...pay, provider: 'Stripe' }), /method/)
    await assert.rejects(
      fulfillOrder({ ...pay, paymentId: 'other' }),
      /reference/
    )
  })
  await t.test(
    'a manual return leaves one halala of shipping outstanding',
    async () => {
      const pay = await reserved('partial', 0.01)
      const { orderId } = pay
      await fulfillOrder(pay)
      const request = {
        orderId,
        selections: [{ clientId: 'partial', quantity: 1 }],
        reason: 'customer_return' as const,
        manualReference: 'manual-1',
        idempotencyKey: 'partial-return',
      }
      await assert.rejects(processOrderReturn(request), /delivery/)
      await Order.updateOne(
        { _id: orderId },
        { $set: { isDelivered: true, status: 'delivered' } }
      )
      await assert.rejects(
        processOrderReturn({ ...request, manualReference: '' }),
        /manual refund reference/
      )
      const result = await processOrderReturn(request)
      await assert.rejects(processOrderReturn(request), /already processed/)
      await inventory('partial', 5)
      const credit = await Invoice.findOne({
        orderId,
        type: 'credit_note',
      }).orFail()
      const original = await Invoice.findOne({
        orderId,
        type: 'invoice',
      }).orFail()
      assert.deepEqual(
        [credit.total, credit.originalInvoiceNumber, credit.creditNoteEventId],
        [115, original.number, result.returnId]
      )
      assert.equal(result.refundedAmount, 115)
      assert.equal(result.fullyRefunded, false)
    }
  )
  await t.test(
    'cancellation releases held stock once and paid cancellations issue one credit note',
    async () => {
      for (const paid of [false, true]) {
        const slug = paid ? 'cancel-paid' : 'cancel-held'
        const pay = await reserved(slug)
        const { orderId } = pay
        if (paid) await fulfillOrder(pay)
        const cancel = () =>
          cancelOrderById(orderId, 'test', { manualReference: 'manual-cancel' })
        await cancel()
        assert.equal((await cancel()).alreadyCancelled, true)
        await inventory(slug, 5)
        assert.equal(
          (await Hold.findOne({ orderId }).orFail()).status,
          'released'
        )
        assert.equal(
          await Invoice.countDocuments({ orderId, type: 'credit_note' }),
          paid ? 1 : 0
        )
      }
    }
  )
  await t.test(
    'Moyasar refunds match the paid capture and restock only at full value',
    async (ctx) => {
      process.env.AUTH_SECRET = 'test-only'
      process.env.MOYASAR_SECRET_KEY = 'test-only'
      process.env.MOYASAR_WEBHOOK_SECRET = 'local-secret'
      const { POST } = await import('../app/api/webhooks/moyasar/route')
      const { NextRequest } = await import('next/server')
      const input = await checkout('dashboard')
      input.paymentMethod = 'Moyasar'
      await User.collection.insertOne({
        _id: new mongoose.Types.ObjectId(String(input.user)),
        name: 'Buyer',
        email: 'dashboard@example.invalid',
      })
      const orderId = String(
        (await createReservedOrder(input, 'dashboard'))._id
      )
      await fulfillOrder({
        orderId,
        provider: 'Moyasar',
        paymentId: 'captured',
        amountPaid: 115,
        currency: 'SAR',
      })
      const payment = {
        id: 'other',
        amount: 11500,
        currency: 'SAR',
        metadata: { orderId },
        refunded: 11500,
        status: 'refunded',
      }
      ctx.mock.method(globalThis, 'fetch', async () => Response.json(payment))
      const notify = async () => {
        const body = JSON.stringify({
          type: 'payment_refunded',
          secret_token: 'local-secret',
          data: { id: payment.id, refunded: payment.refunded },
        })
        const response = await POST(
          new NextRequest('http://localhost/webhook', { method: 'POST', body })
        )
        assert.equal(response.status, 200)
      }
      await notify()
      assert.equal((await Order.findById(orderId).orFail()).refundedAmount, 0)
      payment.id = 'captured'
      payment.refunded = 11499
      await notify()
      await inventory('dashboard', 4, 1)
      assert.equal(
        (await Order.findById(orderId).orFail()).refundedAmount,
        114.99
      )
      payment.refunded = 11500
      await notify()
      await notify()
      await inventory('dashboard', 5)
      assert.equal((await Order.findById(orderId).orFail()).status, 'refunded')
      const notes = await Invoice.find({ orderId, type: 'credit_note' }).sort({
        total: 1,
      })
      assert.deepEqual(
        notes.map((n) => n.total),
        [0.01, 114.99]
      )
    }
  )
  await t.test(
    'PayPal reconciliation skips short captures then fulfills once',
    async () => {
      const { reconcilePayPalPayments } =
        await import('../lib/orders/paypal-reconciliation')
      const input = await checkout('paypal')
      input.paymentMethod = 'PayPal'
      await User.collection.insertOne({
        _id: new mongoose.Types.ObjectId(String(input.user)),
        name: 'Buyer',
        email: 'paypal@example.invalid',
      })
      const order = await createReservedOrder(input, 'paypal')
      await Order.updateOne(
        { _id: order._id },
        {
          $set: {
            createdAt: new Date(Date.now() - 300000),
            paypalCaptureId: capture.id,
          },
        },
        { timestamps: false, overwriteImmutable: true }
      )
      assert.equal((await reconcilePayPalPayments())[0]?.outcome, 'skipped')
      await inventory('paypal', 4)
      capture.amount.value = '115.00'
      assert.equal((await reconcilePayPalPayments())[0]?.outcome, 'fulfilled')
      assert.deepEqual(await reconcilePayPalPayments(), [])
      await inventory('paypal', 4, 1)
    }
  )
  await t.test(
    'late Stripe payment after cancellation distinguishes partial from complete gateway refund',
    async () => {
      for (const amount of [11499, 11500]) {
        const slug = 'stripe-' + amount
        const input = await checkout(slug)
        input.paymentMethod = 'Stripe'
        const order = await createReservedOrder(input, slug)
        stripeOrderId = String(order._id)
        stripeRefunded = amount
        await cancelOrderById(stripeOrderId, 'test')
        const result = await fulfillOrder({
          orderId: stripeOrderId,
          provider: 'Stripe',
          paymentId: slug,
          amountPaid: 115,
          currency: 'SAR',
        })
        assert.equal(
          result.recovery?.outcome,
          amount === 11500 ? 'refunded' : 'manual_review'
        )
        const replay = await fulfillOrder({
          orderId: stripeOrderId,
          provider: 'Stripe',
          paymentId: slug,
          amountPaid: 115,
          currency: 'SAR',
        })
        assert.equal(
          replay.recovery?.outcome,
          amount === 11500 ? 'already_refunded' : 'manual_review'
        )
        assert.equal(
          await Invoice.countDocuments({ orderId: stripeOrderId }),
          0
        )
        await inventory(slug, 5)
      }
    }
  )
  await t.test(
    'failed inventory restoration rolls back cancellation and deletion',
    async () => {
      const { deleteUnpaidOrder } =
        await import('../lib/orders/stock-reservations')
      for (const slug of ['delete-atomic', 'cancel-atomic']) {
        const { orderId } = await reserved(slug)
        const action = () =>
          slug === 'delete-atomic'
            ? deleteUnpaidOrder(orderId)
            : cancelOrderById(orderId)
        await Product.updateOne(
          { slug },
          { $set: { 'variants.0.id': 'changed' } }
        )
        await assert.rejects(async () => {
          await action()
        }, /restore reserved inventory/)
        assert.equal(
          (await Order.findById(orderId).orFail()).status,
          'pending_payment'
        )
        assert.equal((await Hold.findOne({ orderId }).orFail()).status, 'held')
        await Product.updateOne({ slug }, { $set: { 'variants.0.id': slug } })
        await action()
        assert.equal(
          (await Hold.findOne({ orderId }).orFail()).status,
          'released'
        )
        await inventory(slug, 5)
        assert.equal(
          await Order.countDocuments({ _id: orderId }),
          slug === 'delete-atomic' ? 0 : 1
        )
      }
      const paid = await reserved('protect-paid')
      await fulfillOrder(paid)
      assert.equal(await deleteUnpaidOrder(paid.orderId), null)
      await inventory('protect-paid', 4, 1)
    }
  )
  await t.test(
    'concurrent shipment requests record one tracking number and block cancellation',
    async () => {
      const { recordShipment } = await import('../lib/orders/shipping')
      const pay = await reserved('dispatch')
      const { orderId } = pay
      const ship = (trackingNumber: string) =>
        recordShipment(orderId, {
          provider: 'manual',
          trackingNumber,
          status: 'in_transit',
        })
      await assert.rejects(ship('unpaid'), /not paid/)
      await fulfillOrder(pay)
      const results = await Promise.allSettled([ship('one'), ship('two')])
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
      await assert.rejects(ship('retry'), /already has/)
      const order = await Order.findById(orderId).orFail()
      assert.ok(['one', 'two'].includes(order.shipment!.trackingNumber))
      assert.equal(
        order.statusHistory?.filter((h) => h.status === 'shipped').length,
        1
      )
      await assert.rejects(cancelOrderById(orderId), /In-transit/)
      await inventory('dispatch', 4, 1)
    }
  )
  await t.test(
    'delivery is recorded once, requires shipment except pickup, and blocks recovery orders',
    async () => {
      const { recordDelivery, recordShipment } =
        await import('../lib/orders/shipping')
      const pay = await reserved('handover')
      const { orderId } = pay
      await fulfillOrder(pay)
      await assert.rejects(recordDelivery(orderId), /shipped/)
      await Order.updateOne(
        { _id: orderId },
        { $set: { isPickup: true, status: 'manual_review' } }
      )
      await assert.rejects(recordDelivery(orderId), /recovery/)
      await Order.updateOne({ _id: orderId }, { $set: { status: 'paid' } })
      await assert.rejects(
        recordShipment(orderId, {
          provider: 'manual',
          trackingNumber: 'pickup',
          status: 'in_transit',
        }),
        /Pickup/
      )
      const results = await Promise.all([
        recordDelivery(orderId),
        recordDelivery(orderId),
      ])
      assert.equal(results.filter(Boolean).length, 1)
      const saved = await Order.findById(orderId).orFail()
      assert.equal(
        saved.statusHistory?.filter((h) => h.status === 'delivered').length,
        1
      )
      assert.equal(saved.shipment?.deliveredAt, undefined)
      const shipped = await reserved('shipped')
      await fulfillOrder(shipped)
      await recordShipment(shipped.orderId, {
        provider: 'manual',
        trackingNumber: 'regular',
        status: 'in_transit',
      })
      const delivered = await recordDelivery(shipped.orderId)
      assert.equal(delivered?.shipment?.status, 'delivered')
      assert.equal(await recordDelivery(shipped.orderId), null)
    }
  )
  await t.test(
    'missing paid variants never count as restocked and can be retried',
    async () => {
      const { restockFullyRefundedOrder } =
        await import('../lib/orders/refund-order')
      for (const slug of ['paid-cancel', 'paid-return', 'paid-webhook']) {
        const payment = await reserved(slug)
        const { orderId } = payment
        await fulfillOrder(payment)
        if (slug === 'paid-return')
          await Order.updateOne(
            { _id: orderId },
            { $set: { isDelivered: true, status: 'delivered' } }
          )
        if (slug === 'paid-webhook')
          await Order.updateOne(
            { _id: orderId },
            { $set: { refundedAmount: 115, status: 'refunded' } }
          )
        const action = async () => {
          if (slug === 'paid-cancel')
            await cancelOrderById(orderId, 'test', {
              manualReference: 'cancel',
            })
          if (slug === 'paid-return')
            await processOrderReturn({
              orderId,
              reason: 'customer_return',
              selections: [{ clientId: slug, quantity: 1 }],
              manualReference: 'return',
              idempotencyKey: slug,
            })
          if (slug === 'paid-webhook') await restockFullyRefundedOrder(orderId)
        }
        await Product.updateOne(
          { slug },
          { $set: { 'variants.0.id': 'unavailable' } }
        )
        await assert.rejects(action, /restock/)
        assert.equal(
          (await Order.findById(orderId).orFail()).items[0].restockedQuantity,
          0
        )
        await inventory(slug, 4, 1)
        await Product.updateOne({ slug }, { $set: { 'variants.0.id': slug } })
        await action()
        await inventory(slug, 5)
        assert.equal(
          (await Order.findById(orderId).orFail()).items[0].restockedQuantity,
          1
        )
      }
    }
  )
  await t.test(
    'Moyasar cancellation and return check inventory before any refund request',
    async (ctx) => {
      const calls = ctx.mock.method(globalThis, 'fetch', async () => {
        throw new Error('Unexpected gateway request')
      })
      const payment = await reserved('gateway-preflight')
      const { orderId } = payment
      await Order.updateOne(
        { _id: orderId },
        { $set: { paymentMethod: 'Moyasar' } }
      )
      await fulfillOrder({ ...payment, provider: 'Moyasar' })
      await Product.updateOne(
        { slug: 'gateway-preflight' },
        { $set: { 'variants.0.id': 'changed' } }
      )
      await assert.rejects(cancelOrderById(orderId), /Cannot restock/)
      await Order.updateOne(
        { _id: orderId },
        { $set: { isDelivered: true, status: 'delivered' } }
      )
      await assert.rejects(
        processOrderReturn({
          orderId,
          reason: 'customer_return',
          selections: [{ clientId: 'gateway-preflight', quantity: 1 }],
          idempotencyKey: 'preflight',
        }),
        /Cannot restock/
      )
      assert.equal(calls.mock.callCount(), 0)
    }
  )
})
