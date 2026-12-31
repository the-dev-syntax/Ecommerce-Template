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

  await t.test('maintenance leases, failure history, interruption and recovery', async () => {
    const { beginRun, finishRun, maintenanceHealth } = await import('../lib/maintenance/runs')
    const job = 'payment-recovery'
    const health = async () => (await maintenanceHealth()).find(item => item.job === job)!
    assert.equal((await health()).status, 'never')
    const attempts = await Promise.all([beginRun(job), beginRun(job)])
    assert.equal(attempts.filter(Boolean).length, 1)
    const first = attempts.find(Boolean)!
    await finishRun(job, first, 503)
    assert.equal((await health()).status, 'failed')
    const second = await beginRun(job)
    assert.ok(second)
    await finishRun(job, second, 200)
    assert.equal((await health()).status, 'healthy')
    const abandoned = await beginRun(job, new Date(Date.now() - 360000))
    assert.ok(abandoned)
    assert.equal((await health()).status, 'stalled')
    const replacement = await beginRun(job)
    assert.ok(replacement)
    await assert.rejects(finishRun(job, abandoned, 200))
    assert.equal(await beginRun(job), null)
    await finishRun(job, replacement, 200)
    const saved = await mongoose.connection.db!.collection<import('../lib/maintenance/status').JobState>('maintenance_jobs').findOne({ _id: job })
    assert.deepEqual(saved?.history.map(run => run.outcome), ['failure', 'success', 'interrupted', 'success'])
    assert.equal((await health()).alert, false)
  })
  await t.test(
    'catalogue preview, preservation, rollback and optional unpublishing',
    async () => {
      const { default: InventoryAdjustment } = await import(
        '../lib/db/models/inventory-adjustment.model'
      )
      await Product.create({
        ...product('existing', 50),
        numSales: 7,
        numReviews: 3,
      })
      await Product.create(product('extra'))
      // Customers bought 20 units: live stock is 30 while the source says 99.
      await Product.updateOne(
        { slug: 'existing' },
        { $set: { countInStock: 30, 'variants.0.countInStock': 30 } }
      )
      const products = [
        { ...product('existing', 99), name: 'Updated soap' },
        product('inserted', 8),
      ]
      const baselineAdjustments = await InventoryAdjustment.countDocuments()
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

      // Ordinary sync updates information only and preserves live stock.
      const ordinary = await syncCatalogue(products, false, false)
      assert.equal(ordinary.importStock, false)
      assert.equal(ordinary.stockAdjustments, 0)
      const saved = await Product.findOne({ slug: 'existing' }).orFail()
      assert.deepEqual(
        [
          saved.name,
          saved.numReviews,
          saved.countInStock,
          saved.variants![0].id,
          saved.variants![0].countInStock,
        ],
        ['Updated soap', 3, 30, 'existing', 30]
      )
      const inserted = await Product.findOne({ slug: 'inserted' }).orFail()
      assert.deepEqual(
        [inserted.countInStock, inserted.variants![0].countInStock],
        [0, 0]
      )
      assert.equal(await Product.countDocuments({ isPublished: true }), 3)
      assert.equal(
        await InventoryAdjustment.countDocuments(),
        baselineAdjustments
      )

      // Dry-run stock import previews changes without touching stock/history.
      const stockPreview = await syncCatalogue(products, {
        dryRun: true,
        importStock: true,
      })
      assert.equal(stockPreview.importStock, true)
      assert.equal(stockPreview.stockAdjustments, 2)
      assert.equal(
        (await Product.findOne({ slug: 'existing' }).orFail()).countInStock,
        30
      )
      assert.equal(
        await InventoryAdjustment.countDocuments(),
        baselineAdjustments
      )

      // Explicit stock import updates stock by variant id and records history.
      const stockImport = await syncCatalogue(products, { importStock: true })
      assert.equal(stockImport.stockAdjustments, 2)
      const stockSaved = await Product.findOne({ slug: 'existing' }).orFail()
      assert.deepEqual(
        [
          stockSaved.countInStock,
          stockSaved.variants![0].id,
          stockSaved.variants![0].countInStock,
        ],
        [99, 'existing', 99]
      )
      const insertedStock = await Product.findOne({
        slug: 'inserted',
      }).orFail()
      assert.equal(insertedStock.variants![0].id, 'inserted')
      assert.deepEqual(
        [
          insertedStock.countInStock,
          insertedStock.variants![0].countInStock,
        ],
        [8, 8]
      )
      const adjustments = await InventoryAdjustment.find({
        source: 'stock_import',
      })
        .sort({ createdAt: 1 })
        .lean()
      assert.equal(adjustments.length, 2)
      const existingAdjustment = adjustments.find(
        (entry) => entry.product === String(stockSaved._id)
      )
      assert.ok(existingAdjustment)
      assert.deepEqual(
        [
          existingAdjustment.previousStock,
          existingAdjustment.newStock,
          existingAdjustment.quantityChange,
          existingAdjustment.variantId,
          existingAdjustment.reason,
        ],
        [30, 99, 69, 'existing', 'catalogue_sync']
      )
      const insertedAdjustment = adjustments.find(
        (entry) => entry.product === String(insertedStock._id)
      )
      assert.ok(insertedAdjustment)
      assert.deepEqual(
        [
          insertedAdjustment.previousStock,
          insertedAdjustment.newStock,
          insertedAdjustment.quantityChange,
          insertedAdjustment.variantId,
        ],
        [0, 8, 8, 'inserted']
      )

      // Extras stay published unless --unpublish-missing is explicitly set.
      await syncCatalogue(products, false, false)
      assert.equal(
        (await Product.findOne({ slug: 'extra' }).orFail()).isPublished,
        true
      )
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
  const accountId = new mongoose.Types.ObjectId()
  const sent: { email: string; token: string }[] = []
  const resetMessages: { email: string; resetLink: string }[] = []
  let sessionUserId = String(accountId)
  const noop = async () => {}
  stub('../auth', {
    auth: async () => ({ user: { id: sessionUserId, name: 'Buyer' } }),
  })
  stub('../lib/actions/setting.actions', {
    getSetting: async () => ({ common: { pageSize: 10 }, features: { browsingHistory: true } }),
  })
  stub('../lib/utils-serverOnly', { revalidateAllLocales: noop })
  stub('../lib/audit', {})
  stub('../lib/rate-limit', {
    limitCatalogReadsByIP: noop,
    limitAuthActionsByIP: noop,
    checkAndSetEmailRateLimit: noop,
    incrementIPEmailTokenAttempt: noop,
    resetIPAttempt: noop,
    limitPasswordResetRequests: noop,
    limitPasswordResetConfirm: noop,
  })
  stub('../emails', {
    sendVerificationEmail: async (message: (typeof sent)[number]) => {
      sent.push(message)
    },
    sendPasswordResetEmail: async (message: (typeof resetMessages)[number]) => {
      resetMessages.push(message)
    },
  })
  const account = await import('../lib/actions/user.actions')
  const bcrypt = await import('bcryptjs')
  const currentPassword = 'Local-Only-123!'
  await User.collection.insertOne({
    _id: accountId,
    name: 'Buyer',
    email: 'before@example.com',
    emailVerified: new Date(),
    password: await bcrypt.hash(currentPassword, 4),
    passwordResetToken: 'previous',
    passwordResetExpires: new Date(Date.now() + 3600000),
  })
  await t.test(
    'first email change message works in the six-digit verification form',
    async () => {
      const email = 'updated@example.com'
      const started = await account.updateUserEmail({ email, currentPassword })
      assert.ok(started.success, started.message)
      assert.equal(sent[0].email, email)
      assert.equal(sent[0].token.length, 6)
      assert.equal(
        (await User.findById(accountId).orFail()).email,
        'before@example.com'
      )
      assert.equal((await account.verifyEmailOtp(sent[0].token)).success, true)
      const saved = await User.findById(accountId)
        .select('+passwordResetToken +pendingEmail')
        .orFail()
      assert.equal(saved.email, email)
      assert.ok(!saved.pendingEmail && !saved.passwordResetToken)
    }
  )
  await t.test(
    'expired email changes cannot be revived by resending a code',
    async () => {
      const count = sent.length
      await User.updateOne(
        { _id: String(accountId) },
        {
          $set: {
            pendingEmail: 'expired@example.com',
            pendingEmailExpires: new Date(0),
          },
        }
      )
      await account.sendVerifyEmailAgain()
      assert.equal(sent.length, count)
    }
  )
  await t.test(
    'password reset closes pending email changes and consumes the reset link',
    async () => {
      const { generateVerificationToken } = await import('../lib/utils')
      const { token, hashedToken } = generateVerificationToken()
      await User.updateOne(
        { _id: String(accountId) },
        {
          $set: {
            pendingEmail: 'stale@example.com',
            pendingEmailToken: 'stale',
            pendingEmailExpires: new Date(Date.now() + 60000),
            passwordResetToken: hashedToken,
            passwordResetExpires: new Date(Date.now() + 60000),
          },
        }
      )
      const newPassword = 'Test-local-234!'
      const input = { token, newPassword, confirmPassword: newPassword }
      assert.equal((await account.resetPassword(input)).success, true)
      const saved = await User.findById(accountId)
        .select(
          '+pendingEmail +pendingEmailToken +pendingEmailExpires +passwordResetToken'
        )
        .orFail()
      assert.ok(
        !saved.pendingEmail &&
          !saved.pendingEmailToken &&
          !saved.pendingEmailExpires &&
          !saved.passwordResetToken
      )
      assert.equal((await account.resetPassword(input)).success, false)
    }
  )
  await t.test(
    'registration hashes passwords, verifies OTP, authenticates and enforces case-insensitive uniqueness',
    async () => {
      const rawEmail = 'Registration.User@Example.COM'
      const email = 'registration.user@example.com'
      const password = 'Register-Pass-1!'
      const sentBefore = sent.length
      const registered = await account.registerUser({
        name: 'New Customer',
        email: rawEmail,
        password,
        confirmPassword: password,
        termsAccepted: true,
      })
      assert.equal(registered.success, true)
      const saved = await User.findOne({ email })
        .collation({ locale: 'en', strength: 2 })
        .select('+password +verificationToken +verificationTokenExpires')
        .orFail()
      assert.equal(saved.email, email)
      assert.equal(saved.emailVerified, null)
      assert.equal(typeof saved.password, 'string')
      assert.notEqual(saved.password, password)
      assert.equal(await bcrypt.compare(password, saved.password!), true)
      assert.ok(saved.verificationToken)
      assert.ok(
        saved.verificationTokenExpires &&
          new Date(saved.verificationTokenExpires).getTime() > Date.now()
      )
      assert.equal(sent.length, sentBefore + 1)
      const verification = sent[sent.length - 1]
      assert.equal(verification.email, email)
      assert.match(verification.token, /^\d{6}$/)
      const crypto = await import('node:crypto')
      assert.equal(
        crypto.createHash('sha256').update(verification.token).digest('hex'),
        saved.verificationToken
      )

      sessionUserId = String(saved._id)
      const wrongCode = verification.token === '000000' ? '111111' : '000000'
      assert.equal((await account.verifyEmailOtp(wrongCode)).success, false)
      assert.equal(
        (await User.findById(saved._id).orFail()).emailVerified,
        null
      )
      assert.equal((await account.verifyEmailOtp(verification.token)).success, true)
      const verified = await User.findById(saved._id)
        .select('+verificationToken +verificationTokenExpires')
        .orFail()
      assert.ok(verified.emailVerified instanceof Date)
      assert.ok(!verified.verificationToken)
      assert.ok(!verified.verificationTokenExpires)

      const authenticated = await User.authenticate(rawEmail, password)
      assert.equal(authenticated?.id, String(saved._id))
      assert.equal(await User.authenticate(email, 'Wrong-Password-9!'), null)
      assert.equal(await User.authenticate(email, 'Wrong-Password-9!'), null)

      // Verified duplicate registration is enumeration-safe and creates no account.
      const duplicate = await account.registerUser({
        name: 'Duplicate',
        email: 'REGISTRATION.USER@example.com',
        password: 'Another-Pass-2@',
        confirmPassword: 'Another-Pass-2@',
        termsAccepted: true,
      })
      assert.equal(duplicate.success, true)
      assert.equal(sent.length, sentBefore + 1)
      assert.equal(
        await User.countDocuments({ email }).collation({
          locale: 'en',
          strength: 2,
        }),
        1
      )
      await assert.rejects(
        async () => {
          await User.collection.insertOne({
            name: 'Duplicate',
            email: 'REGISTRATION.USER@example.com',
            password: 'not-a-real-hash',
          })
        },
        /E11000|duplicate key/i
      )
      sessionUserId = String(accountId)
    }
  )
  await t.test(
    'password recovery request stores hash/expiry, uses beta link and invalidates sessions',
    async () => {
      const previousSiteUrl = process.env.NEXT_PUBLIC_SITE_URL
      process.env.NEXT_PUBLIC_SITE_URL = 'https://beta.hdhderma.com'
      try {
        const crypto = await import('node:crypto')
        const { checkTokenVersion } = await import('../lib/session-revocation')
        const before = await User.findById(accountId)
          .select('+passwordResetToken +passwordResetExpires +password')
          .orFail()
        const beforeVersion = before.tokenVersion ?? 0
        const oldPassword = 'Test-local-234!'
        assert.equal(await bcrypt.compare(oldPassword, before.password!), true)
        assert.equal(await User.authenticate('updated@example.com', oldPassword).then(Boolean), true)

        const resetBefore = resetMessages.length
        const requested = await account.requestPasswordReset({
          email: '  UPDATED@Example.COM  ',
        })
        assert.equal(requested.success, true)
        assert.equal(resetMessages.length, resetBefore + 1)
        const message = resetMessages[resetMessages.length - 1]
        assert.equal(message.email, 'updated@example.com')
        const link = new URL(message.resetLink)
        assert.equal(link.origin, 'https://beta.hdhderma.com')
        assert.equal(link.pathname, '/reset-password')
        const token = link.searchParams.get('token')
        assert.match(token ?? '', /^[0-9a-f]{64}$/)
        const requestedUser = await User.findById(accountId)
          .select('+passwordResetToken +passwordResetExpires')
          .orFail()
        assert.equal(
          requestedUser.passwordResetToken,
          crypto.createHash('sha256').update(token!).digest('hex')
        )
        const expiresIn = new Date(requestedUser.passwordResetExpires!).getTime() - Date.now()
        assert.ok(expiresIn > 29 * 60 * 1000 && expiresIn <= 30 * 60 * 1000 + 5000)
        assert.equal(requestedUser.tokenVersion ?? 0, beforeVersion)

        const newPassword = 'Reset-Integration-2@'
        const reset = await account.resetPassword({
          token: token!,
          newPassword,
          confirmPassword: newPassword,
        })
        assert.equal(reset.success, true)
        const after = await User.findById(accountId)
          .select('+passwordResetToken +passwordResetExpires +password')
          .orFail()
        assert.ok(!after.passwordResetToken)
        assert.ok(!after.passwordResetExpires)
        assert.ok(after.passwordChangedAt instanceof Date)
        assert.equal(after.tokenVersion, beforeVersion + 1)
        assert.equal(
          checkTokenVersion(beforeVersion, after.tokenVersion),
          'revoked'
        )
        assert.equal(await bcrypt.compare(newPassword, after.password!), true)
        assert.equal(await User.authenticate('updated@example.com', oldPassword), null)
        assert.equal(
          (await User.authenticate('UPDATED@example.com', newPassword))?.id,
          String(accountId)
        )
        const reused = await account.resetPassword({
          token: token!,
          newPassword: 'Reuse-Attempt-3#',
          confirmPassword: 'Reuse-Attempt-3#',
        })
        assert.equal(reused.success, false)
        assert.equal(await User.authenticate('updated@example.com', newPassword).then(Boolean), true)
      } finally {
        if (previousSiteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL
        else process.env.NEXT_PUBLIC_SITE_URL = previousSiteUrl
      }
    }
  )
  await t.test(
    'public catalogue hides expired and unpublished products but keeps undated stock',
    async () => {
      const catalogue = await import('../lib/actions/product.actions')
      await Product.create({
        ...product('past-date'),
        category: 'Expired',
        tags: ['expired-only', 'sample'],
        expiryDate: new Date(0),
      })
      await Product.create({
        ...product('hidden-stock'),
        tags: ['sample'],
        isPublished: false,
      })
      await Product.create({
        ...product('undated-stock'),
        tags: ['sample'],
        expiryDate: null,
      })
      await Product.create({
        ...product('future-stock'),
        tags: ['sample'],
        expiryDate: new Date(Date.now() + 60000),
      })
      assert.equal(
        Boolean(await catalogue.getProductBySlug('past-date')),
        false
      )
      const rows = await catalogue.getProductsByTag({ tag: 'sample' })
      assert.deepEqual(rows.map((p) => p.slug).sort(), [
        'future-stock',
        'undated-stock',
      ])
      assert.ok(!(await catalogue.getAllCategories()).includes('Expired'))
      assert.ok(!(await catalogue.getAllTags()).includes('Expired Only'))
    }
  )
  await t.test(
    'browsing history preserves the default option and filters expired items',
    async () => {
      const { GET } = await import('../app/api/products/browsing-history/route')
      const { NextRequest } = await import('next/server')
      const ids = await Product.find({
        slug: { $in: ['past-date', 'undated-stock'] },
      }).distinct('_id')
      const response = await GET(
        new NextRequest('http://localhost/history?ids=' + ids.join(','))
      )
      const rows = await response.json()
      assert.equal(rows.length, 1)
      assert.equal(rows[0].slug, 'undated-stock')
      assert.equal(rows[0].variants[0].isDefault, true)
      assert.equal(rows[0].variants[0].sku, undefined)
    }
  )

  await t.test('search filters, counts and sorts by the variant shown on the card', async () => {
    const { getAllProducts } = await import('../lib/actions/product.actions')
    const { storefrontVariant } = await import('../lib/product-variants')
    for (const [slug, price, stock] of [['fallback', 30, 0], ['preferred', 50, 1], ['sold-out', 40, 0]] as const) {
      const p = product(slug)
      const v = p.variants![0]
      await Product.create({
        ...p, price, category: 'Price test',
        variants: [
          { ...v, price, countInStock: stock },
          { ...v, isDefault: false, id: slug + '-alt', sku: slug + '-alt', price: 65,
            countInStock: slug === 'sold-out' ? 0 : 1 },
        ],
      })
    }
    const query = { query: 'all', category: 'Price test', tag: 'all', page: 1 }
    const cheap = await getAllProducts({ ...query, price: '0-50', limit: 1 })
    assert.equal(cheap.totalProducts, 2)
    assert.equal(cheap.totalPages, 2)
    const sorted = await getAllProducts({ ...query, sort: 'price-low-to-high' })
    assert.deepEqual(sorted.products.map(p => storefrontVariant(p.variants)?.price), [40, 50, 65])
    const expensive = await getAllProducts({ ...query, sort: 'price-high-to-low', limit: 1 })
    assert.equal(expensive.products[0].slug, 'fallback')
    const exact = await getAllProducts({ ...query, price: '65-65' })
    assert.deepEqual(exact.products.map(p => p.slug), ['fallback'])
  })

  await t.test('homepage links only to visible products and uses catalog images', async () => {
    const { getHomeCatalog } = await import('../lib/home-catalog')
    await Product.create({ ...product('home-active'), category: 'Aardvark' })
    await Product.create({ ...product('home-hidden'), isPublished: false })
    const urls = ['/product/home-active', '/product/missing', '/fr/product/home-hidden', '/product/past-date', '/search']
    const { slides, categories } = await getHomeCatalog(
      urls.map(url => ({ url, title: 'Shop', image: '/banner.jpg', buttonCaption: 'Shop' }))
    )
    assert.deepEqual(slides.map(s => s.url), [urls[0], '/search'])
    assert.deepEqual(categories[0], { name: 'Aardvark', image: '/images/test.png' })
  })
})
