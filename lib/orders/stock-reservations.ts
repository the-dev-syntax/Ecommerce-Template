import { logger } from '@/lib/logger'
import mongoose from 'mongoose'

import StockReservation, {
  type IStockReservation,
  type IStockReservationItem,
} from '@/lib/db/models/stock-reservation.model'
import Product from '@/lib/db/models/product.model'
import type { IOrderInput } from '@/types'
import { CURRENT_TERMS_VERSION } from '@/lib/constants'
import Order from '@/lib/db/models/order.model'
import { connectToDatabase } from '@/lib/db'
import { recordInventoryAdjustment } from '@/lib/inventory/adjustments'
import type { InventoryAdjustmentSource } from '@/lib/db/models/inventory-adjustment.model'

// Online payments may legitimately take a while (3-D Secure, bank redirects).
// The reservation is refreshed when a payment intent/order is created, and the
// cron releases whatever is still unpaid after this window.
export const RESERVATION_TTL_MS = 60 * 60 * 1000
// COD has no gateway deadline, but an abandoned COD order must not hold stock
// forever. The cron releases it after three days unless it is paid/cancelled.
export const COD_RESERVATION_TTL_MS = 72 * 60 * 60 * 1000

function stockIncrement(item: IStockReservationItem, direction: 1 | -1) {
  return {
    countInStock: direction * item.quantity,
    ...(item.variantId
      ? { 'variants.$.countInStock': direction * item.quantity }
      : {}),
  }
}

async function changeStock(
  item: IStockReservationItem,
  direction: 1 | -1,
  session?: mongoose.ClientSession
) {
  const product = await Product.findOneAndUpdate(
    item.variantId
      ? { _id: item.product, 'variants.id': item.variantId }
      : { _id: item.product },
    { $inc: stockIncrement(item, direction) },
    { returnDocument: 'after', session }
  )
  if (!product) throw new Error('Unable to restore reserved inventory')
  return product
}

/** Best-effort audit after a release transaction has committed. */
async function auditRelease(
  reservation: IStockReservation,
  source: InventoryAdjustmentSource,
  reason: string
) {
  for (const item of reservation.items) {
    const product = await Product.findById(item.product)
    if (!product) continue
    const variant = item.variantId
      ? product.variants?.find((entry) => entry.id === item.variantId)
      : undefined
    const newStock = variant ? variant.countInStock : product.countInStock
    await recordInventoryAdjustment({
      product: String(product._id),
      productName: product.name,
      variantId: variant?.id,
      sku: variant?.sku,
      variantLabel: variant
        ? [variant.size, variant.color].filter(Boolean).join(' / ')
        : '',
      previousStock: newStock - item.quantity,
      newStock,
      quantityChange: item.quantity,
      source,
      reason,
      orderId: reservation.orderId,
    })
  }
}

/** Only return a pending order if its inventory is still reserved. */
export async function pendingCheckout(user: string, cartFingerprint: string) {
  const order = await Order.findOne({
    user,
    cartFingerprint,
    status: 'pending_payment',
    isPaid: { $ne: true },
    isCancelled: { $ne: true },
  })
  if (!order) return null
  const orderId = String(order._id)
  const active = await StockReservation.exists({
    orderId,
    status: 'held',
    expiresAt: { $gt: new Date() },
  })
  if (active) return order
  const released = await releaseExpiredReservations(orderId)
  if (!released)
    throw new Error('Order reservation unavailable. Please retry checkout.')
  return null
}

/** Insert the pending order and hold its stock in the same transaction. */
export async function createReservedOrder(
  order: IOrderInput,
  cartFingerprint: string
) {
  const items: IStockReservationItem[] = order.items.map((item) => ({
    product: String(item.product),
    variantId: item.variantId ?? '',
    quantity: item.quantity,
  }))
  const auditEntries: {
    product: string
    productName: string
    variantId?: string
    sku?: string
    variantLabel?: string
    previousStock: number
    newStock: number
    quantityChange: number
  }[] = []

  const now = new Date()
  const notExpired = {
    isPublished: true,
    $or: [{ expiryDate: null }, { expiryDate: { $gte: now } }],
  }

  const createdOrder = await mongoose.connection.transaction(
    async (session) => {
      auditEntries.length = 0
      const [pending] = await Order.create(
        [
          {
            ...order,
            cartFingerprint,
            termsAcceptedAt: new Date(),
            termsVersion: CURRENT_TERMS_VERSION,
            status: 'pending_payment',
            statusHistory: [
              {
                status: 'pending_payment',
                at: new Date(),
                note: 'Order created',
              },
            ],
          },
        ],
        { session }
      )
      for (const item of items) {
        const product = await Product.findOneAndUpdate(
          item.variantId
            ? {
                _id: item.product,
                countInStock: { $gte: item.quantity },
                ...notExpired,
                variants: {
                  $elemMatch: {
                    id: item.variantId,
                    countInStock: { $gte: item.quantity },
                  },
                },
              }
            : {
                _id: item.product,
                countInStock: { $gte: item.quantity },
                ...notExpired,
              },
          { $inc: stockIncrement(item, -1) },
          { returnDocument: 'after', session }
        )
        if (!product) {
          throw new Error('Not enough stock to reserve this order')
        }

        const variant = item.variantId
          ? product.variants?.find((entry) => entry.id === item.variantId)
          : undefined
        const newStock = variant ? variant.countInStock : product.countInStock
        auditEntries.push({
          product: String(product._id),
          productName: product.name,
          variantId: variant?.id,
          sku: variant?.sku,
          variantLabel: variant
            ? [variant.size, variant.color].filter(Boolean).join(' / ')
            : '',
          previousStock: newStock + item.quantity,
          newStock,
          quantityChange: -item.quantity,
        })
      }

      await StockReservation.create(
        [
          {
            orderId: String(pending._id),
            items,
            status: 'held',
            expiresAt: new Date(
              Date.now() +
                (order.paymentMethod === 'Cash On Delivery'
                  ? COD_RESERVATION_TTL_MS
                  : RESERVATION_TTL_MS)
            ),
          },
        ],
        { session }
      )
      return pending
    }
  )

  for (const entry of auditEntries) {
    await recordInventoryAdjustment({
      ...entry,
      source: 'order_reserved',
      reason: 'Order stock reservation',
      orderId: String(createdOrder._id),
    })
  }

  return createdOrder
}

/**
 * Keep an unpaid order's stock hold alive while the customer works through a
 * gateway. Reject payment initiation if the hold is no longer active.
 */
export async function extendStockReservation(
  orderId: string,
  ttlMs = RESERVATION_TTL_MS
) {
  const now = new Date()
  const result = await StockReservation.updateOne(
    { orderId: String(orderId), status: 'held', expiresAt: { $gt: now } },
    { $max: { expiresAt: new Date(now.getTime() + ttlMs) } }
  )
  if (!result.matchedCount)
    throw new Error('Stock reservation expired. Please restart checkout.')
}

/** Mark a reservation released after the caller has already restocked it. */
export async function markStockReservationReleased(orderId: string) {
  await StockReservation.updateOne(
    { orderId: String(orderId), status: { $ne: 'released' } },
    { $set: { status: 'released' } }
  )
}

/**
 * Release an unpaid/cancelled order's held stock. The claim, all product
 * restocks and the final status write run in one transaction, so a crash
 * cannot leave a partially restocked reservation.
 */
export async function releaseStockReservation(orderId: string, restock = true) {
  const session = await mongoose.connection.startSession()
  let reservation: IStockReservation | null = null
  let committed = false

  try {
    await session.withTransaction(async () => {
      reservation = await StockReservation.findOneAndUpdate(
        { orderId: String(orderId), status: 'held' },
        { $set: { status: 'releasing' } },
        { returnDocument: 'after', session }
      )
      const claimed = reservation
      if (!claimed) return

      if (restock) {
        for (const item of claimed.items) {
          await changeStock(item, 1, session)
        }
      }
      await StockReservation.updateOne(
        { _id: claimed._id },
        { $set: { status: 'released' } },
        { session }
      )
      committed = true
    })
  } finally {
    await session.endSession()
  }

  if (!committed || !reservation) return false
  if (restock)
    await auditRelease(
      reservation,
      'reservation_released',
      'Order cancelled or deleted'
    )
  return true
}

/** Release expired unpaid reservations. Safe to call repeatedly. */
export async function releaseExpiredReservations(orderId?: string) {
  await connectToDatabase()
  const expired = await StockReservation.find({
    status: 'held',
    expiresAt: { $lte: new Date() },
    ...(orderId ? { orderId } : {}),
  })
    .sort({ expiresAt: 1 })
    .limit(50)
    .select('_id orderId')
    .lean()

  let releasedCount = 0
  let failures = 0
  for (const candidate of expired) {
    const session = await mongoose.connection.startSession()
    let claimedReservation: IStockReservation | null = null
    let committed = false
    let skippedPaid = false

    try {
      await session.withTransaction(async () => {
        committed = false
        skippedPaid = false
        claimedReservation = await StockReservation.findOneAndUpdate(
          {
            _id: candidate._id,
            status: 'held',
            expiresAt: { $lte: new Date() },
          },
          { $set: { status: 'releasing' } },
          { returnDocument: 'after', session }
        )
        const claimed = claimedReservation
        if (!claimed) return

        // A payment may have completed between the query above and this claim.
        // Never restock a paid order: fulfillment owns the held stock. Keep the
        // reservation committed instead, otherwise the stock would be
        // decremented twice or restored while an order is paid.
        const order = await Order.findById(claimed.orderId).session(session)
        if (order?.isPaid) {
          await StockReservation.updateOne(
            { _id: claimed._id },
            { $set: { status: 'committed' } },
            { session }
          )
          skippedPaid = true
          return
        }

        for (const item of claimed.items) {
          await changeStock(item, 1, session)
        }
        await StockReservation.updateOne(
          { _id: claimed._id },
          { $set: { status: 'released' } },
          { session }
        )
        // Close the abandoned pending order so it frees the open-order unique
        // index slot for the customer's next checkout attempt.
        if (order && !order.isPaid && order.status === 'pending_payment') {
          await Order.updateOne(
            { _id: order._id, isPaid: { $ne: true } },
            {
              $set: {
                status: 'cancelled',
                isCancelled: true,
                cancelledAt: new Date(),
                cancelReason: 'Payment window expired',
              },
              $push: {
                statusHistory: {
                  status: 'cancelled',
                  at: new Date(),
                  note: 'Stock reservation expired before payment',
                },
              },
            },
            { session }
          )
        }
        committed = true
      })
    } catch (error) {
      failures += 1
      logger.error(
        `Failed to release expired reservation ${String(candidate._id)}:`,
        error
      )
    } finally {
      await session.endSession()
    }

    if (committed && claimedReservation) {
      await auditRelease(
        claimedReservation,
        'reservation_expired',
        'Stock reservation expired'
      )
      releasedCount += 1
    } else if (skippedPaid) {
      logger.info(`Skipped expiry for paid order ${candidate.orderId}`)
    }
  }

  if (failures)
    throw new Error(`Failed to release ${failures} stock reservations`)
  return releasedCount
}
