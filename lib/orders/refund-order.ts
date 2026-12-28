import { logger } from '@/lib/logger'
import mongoose from 'mongoose'

import { connectToDatabase } from '@/lib/db'
import Order, { IOrder, type OrderWithUser } from '@/lib/db/models/order.model'
import OrderReturn, {
  type RefundProvider,
} from '@/lib/db/models/order-return.model'
import Product from '@/lib/db/models/product.model'
import { createInvoiceForOrder } from '@/lib/invoices/invoice'
import { recordInventoryAdjustment } from '@/lib/inventory/adjustments'
import { remainingRestockQuantity } from '@/lib/orders/restock'
import {
  auditReleasedHold,
  releaseOrderHold,
} from '@/lib/orders/stock-reservations'
import {
  calculateCancellationLines,
  calculateReturnLines,
  getShippingRefundAmount,
  toCreditNoteLines,
  type ReturnSelection,
} from '@/lib/returns/calculations'
import type { RefundReason } from '@/lib/returns/policy'
import { queueZatcaForInvoice } from '@/lib/zatca/service'
import { sendReturnConfirmationEmail } from '@/emails'
import {
  fetchMoyasarPayment,
  isMoyasarRefundable,
  refundMoyasarPayment,
  voidMoyasarPayment,
  type MoyasarPayment,
} from '@/lib/payments/moyasar'
import { gatewayRefundCoversRequest } from '@/lib/returns/refund-state'
import { round2 } from '@/lib/utils'

// Check before calling the gateway. The transactional update checks again
// because stock records can change while the remote refund is in progress.
async function checkRestockTargets(lines: { product: string; variantId?: string }[]) {
  if (!lines.length) return
  const products = await Product.find({ _id: { $in: lines.map(line => line.product) } })
    .select('_id variants.id').lean()
  const byId = new Map(products.map(product => [String(product._id), product]))
  for (const line of lines) {
    const product = byId.get(String(line.product))
    if (!product || (line.variantId && !product.variants?.some(v => v.id === line.variantId))) {
      throw new Error('Cannot restock a missing product or variant')
    }
  }
}

function getMoyasarPaymentId(order: IOrder): string {
  const paymentId = order.moyasarPaymentId ?? order.paymentResult?.id
  if (!paymentId) throw new Error('Payment reference is missing')
  return paymentId
}

function assertMoyasarOrder(order: IOrder) {
  if (order.paymentMethod !== 'Moyasar')
    throw new Error(
      'Automatic refunds are only supported for Moyasar orders. Record a manual refund instead.'
    )
}

export interface ProcessOrderReturnInput {
  orderId: string
  selections: ReturnSelection[]
  reason: RefundReason
  policyOverrideReason?: string
  manualReference?: string
  idempotencyKey: string
  forceManual?: boolean
  createdBy?: string
  createdByEmail?: string
}

export interface ProcessOrderReturnResult {
  order: IOrder
  returnId: string
  refundAmount: number
  refundedAmount: number
  provider: RefundProvider
  fullyRefunded: boolean
}

/**
 * Item-level return/refund.
 *
 * - Only delivered, paid orders are eligible (pre-delivery orders are cancelled).
 * - Prices and VAT come from the order snapshots, never from the browser.
 * - Shipping is excluded for change-of-mind returns and included for
 *   defective/wrong-item returns.
 * - A final-sale item requires a defective/wrong-item override reason.
 * - Only return_and_refund quantities are restocked.
 * - Moyasar allows one refund call per payment. The first refund is automatic;
 *   later refunds on the same payment are recorded manually.
 */
export async function processOrderReturn(
  input: ProcessOrderReturnInput
): Promise<ProcessOrderReturnResult> {
  await connectToDatabase()

  const order = await Order.findById(input.orderId)
  if (!order) throw new Error('Order not found')
  if (!order.isPaid) throw new Error('Order is not paid')
  if (order.isCancelled) throw new Error('Cancelled orders cannot be refunded')
  if (!order.isDelivered) {
    throw new Error(
      'Returns can only be processed after delivery. Cancel the order instead.'
    )
  }
  if (!input.idempotencyKey?.trim()) {
    throw new Error('A refund request key is required')
  }

  const existingReturn = await OrderReturn.findOne({
    orderId: String(order._id),
    idempotencyKey: input.idempotencyKey,
  }).lean()
  if (existingReturn) {
    throw new Error('This refund request was already processed')
  }

  const taxInclusive = order.taxInclusive ?? true
  const taxRate = order.taxRate ?? 0.15
  const calculationOptions = { taxInclusive, taxRate }
  const lines = calculateReturnLines(
    order.items,
    input.selections,
    input.reason,
    calculationOptions
  )

  const overrideReason = input.policyOverrideReason?.trim()
  const needsOverride = lines.some(
    (line) => line.returnPolicy === 'final_sale'
  )
  if (needsOverride && !overrideReason) {
    throw new Error(
      'A reason is required when refunding a final-sale item'
    )
  }
  if (overrideReason && overrideReason.length > 500) {
    throw new Error('Override reason is too long')
  }

  const shippingAmount = getShippingRefundAmount(
    round2(order.shippingPrice + (order.codFee ?? 0)),
    input.reason,
    order.shippingRefunded ?? false
  )
  const itemsRefund = round2(
    lines.reduce((sum, line) => sum + line.grossAmount, 0)
  )
  const refundAmount = round2(itemsRefund + shippingAmount)
  if (refundAmount <= 0) throw new Error('Refund amount must be at least 0.01')

  const previousRefunded = round2(order.refundedAmount ?? 0)
  const isMoyasar = order.paymentMethod === 'Moyasar'
  const canAutoRefund =
    isMoyasar && previousRefunded <= 0 && !input.forceManual
  const provider: RefundProvider = canAutoRefund ? 'Moyasar' : 'Manual'

  let refundedAmount = previousRefunded
  let refundReference = input.manualReference?.trim()
  let fullyRefunded = false
  let paymentStatus: string | undefined

  if (provider === 'Moyasar') {
    assertMoyasarOrder(order)
    await checkRestockTargets(lines.filter(line => line.returnPolicy === 'return_and_refund'))
    const paymentId = getMoyasarPaymentId(order)
    const payment = await fetchMoyasarPayment(paymentId)
    const gatewayRefunded = round2((payment.refunded ?? 0) / 100)
    const alreadyRefunded = gatewayRefundCoversRequest({
      gatewayRefunded,
      recordedRefunded: previousRefunded,
      requested: refundAmount,
    })

    if (alreadyRefunded) {
      // A previous attempt refunded at the gateway but the local transaction
      // did not commit. Finalize from the gateway state without charging again.
      refundReference = payment.id
      refundedAmount = gatewayRefunded
      paymentStatus =
        gatewayRefunded >= payment.amount / 100 ? 'refunded' : payment.status
    } else {
      if (!isMoyasarRefundable(payment.status)) {
        throw new Error(`Payment cannot be refunded (status: ${payment.status})`)
      }

      const remainingHalalas = payment.amount - (payment.refunded ?? 0)
      const requestedHalalas = Math.round(refundAmount * 100)
      if (requestedHalalas < 1) {
        throw new Error('Refund amount must be at least 0.01')
      }
      if (requestedHalalas > remainingHalalas) {
        throw new Error('Refund amount exceeds the remaining payment')
      }

      let updatedPayment: MoyasarPayment
      try {
        updatedPayment =
          requestedHalalas === remainingHalalas
            ? await refundMoyasarPayment(paymentId)
            : await refundMoyasarPayment(paymentId, requestedHalalas)
      } catch (error) {
        // A parallel or retried call may have applied the refund already.
        const refreshed = await fetchMoyasarPayment(paymentId)
        const refreshedRefunded = round2((refreshed.refunded ?? 0) / 100)
        if (
          gatewayRefundCoversRequest({
            gatewayRefunded: refreshedRefunded,
            recordedRefunded: previousRefunded,
            requested: refundAmount,
          })
        ) {
          updatedPayment = refreshed
        } else {
          throw error
        }
      }

      refundReference = updatedPayment.id
      refundedAmount = round2(
        (updatedPayment.refunded ??
          (payment.refunded ?? 0) + requestedHalalas) / 100
      )
      paymentStatus =
        refundedAmount >= payment.amount / 100 ? 'refunded' : payment.status
    }
  } else {
    if (round2(previousRefunded + refundAmount) > round2(order.totalPrice))
      throw new Error('Refund exceeds the order total')
    if (!refundReference)
      throw new Error(
        'A manual refund reference is required before recording this refund.'
      )
  }

  if (provider === 'Moyasar' && refundedAmount > round2(order.totalPrice)) {
    throw new Error('Refund exceeds the order total')
  }

  const refundedAt = new Date()
  const session = await mongoose.connection.startSession()
  let returnId = ''
  const restockAudit: {
    product: string
    productName: string
    variantId?: string
    sku?: string
    variantLabel?: string
    previousStock: number
    newStock: number
    quantityChange: number
    source: 'return_restocked' | 'order_cancelled'
    orderId: string
    returnId?: string
  }[] = []

  try {
    await session.withTransaction(async () => {
      restockAudit.length = 0
      const fresh = await Order.findById(input.orderId).session(session)
      if (!fresh) throw new Error('Order not found')
      if (!fresh.isPaid) throw new Error('Order is not paid')
      if (fresh.isCancelled) throw new Error('Order is cancelled')

      // Revalidate against concurrent returns before writing counters.
      const freshLines = calculateReturnLines(
        fresh.items,
        input.selections,
        input.reason,
        calculationOptions
      )
      const freshShipping = getShippingRefundAmount(
        round2(fresh.shippingPrice + (fresh.codFee ?? 0)),
        input.reason,
        fresh.shippingRefunded ?? false
      )
      const freshRefund = round2(
        freshLines.reduce((sum, line) => sum + line.grossAmount, 0) +
          freshShipping
      )
      if (freshRefund !== refundAmount) {
        throw new Error('The order changed while the refund was processed')
      }
      const freshPreviousRefunded = round2(fresh.refundedAmount ?? 0)
      const nextRefundedAmount =
        provider === 'Moyasar'
          ? refundedAmount
          : round2(freshPreviousRefunded + freshRefund)
      if (nextRefundedAmount > round2(fresh.totalPrice)) {
        throw new Error('Refund exceeds the order total')
      }
      refundedAmount = nextRefundedAmount
      fullyRefunded =
        nextRefundedAmount === round2(fresh.totalPrice)

      const [createdReturn] = await OrderReturn.create(
        [
          {
            orderId: String(fresh._id),
            kind: 'return',
            idempotencyKey: input.idempotencyKey,
            items: freshLines.map((line) => ({
              clientId: line.clientId,
              product: line.product,
              name: line.name,
              quantity: line.quantity,
              returnPolicy: line.returnPolicy,
              variantId: line.variantId ?? '',
              sku: line.sku ?? '',
              variantLabel: line.variantLabel ?? '',
              netAmount: line.netAmount,
              vatAmount: line.vatAmount,
              grossAmount: line.grossAmount,
              restocked: line.returnPolicy === 'return_and_refund',
            })),
            reason: input.reason,
            policyOverrideReason: overrideReason ?? '',
            shippingRefunded: freshShipping > 0,
            shippingAmount: freshShipping,
            refundAmount,
            refundProvider: provider,
            refundReference: refundReference ?? '',
            refundedAt,
            createdBy: input.createdBy ?? '',
            notes: overrideReason,
          },
        ],
        { session }
      )
      returnId = String(createdReturn._id)

      for (const line of freshLines) {
        const restock = line.returnPolicy === 'return_and_refund'
        await Order.updateOne(
          { _id: fresh._id, 'items.clientId': line.clientId },
          {
            $inc: {
              'items.$.refundedQuantity': line.quantity,
              ...(restock
                ? { 'items.$.restockedQuantity': line.quantity }
                : {}),
            },
          },
          { session }
        )

        if (restock) {
          const increment = {
            countInStock: line.quantity,
            numSales: -line.quantity,
            ...(line.variantId
              ? { 'variants.$.countInStock': line.quantity }
              : {}),
          }
          const product = await Product.findOneAndUpdate(
            line.variantId
              ? { _id: line.product, 'variants.id': line.variantId }
              : { _id: line.product },
            { $inc: increment },
            { returnDocument: 'after', session }
          )
          if (!product) throw new Error('Cannot restock a missing product or variant')
          const variant = line.variantId
            ? product.variants?.find((entry) => entry.id === line.variantId)
            : undefined
          const newStock = variant
            ? variant.countInStock
            : product.countInStock
          restockAudit.push({
            product: String(product._id),
            productName: product.name,
            variantId: variant?.id,
            sku: variant?.sku,
            variantLabel: variant
              ? [variant.size, variant.color].filter(Boolean).join(' / ')
              : '',
            previousStock: newStock - line.quantity,
            newStock,
            quantityChange: line.quantity,
            source: 'return_restocked',
            orderId: String(fresh._id),
            returnId,
          })
        }
      }

      const paymentUpdate =
        provider === 'Moyasar'
          ? {
              paymentResult: {
                id: order.paymentResult?.id,
                status: paymentStatus ?? order.paymentResult?.status,
                email_address: order.paymentResult?.email_address ?? '',
                pricePaid:
                  order.paymentResult?.pricePaid ??
                  order.totalPrice.toFixed(2),
              },
            }
          : {}

      const allItemsRefunded = fresh.items.every((item) => {
        if (item.quantity <= 0) return true
        const selected =
          freshLines.find((line) => line.clientId === item.clientId)
            ?.quantity ?? 0
        return (item.refundedQuantity ?? 0) + selected >= item.quantity
      })
      const nextStatus = fullyRefunded
        ? 'refunded'
        : allItemsRefunded
          ? 'returned'
          : fresh.status

      await Order.updateOne(
        { _id: fresh._id },
        {
          $set: {
            refundedAmount,
            refundedAt,
            ...(nextStatus ? { status: nextStatus } : {}),
            ...(freshShipping > 0 ? { shippingRefunded: true } : {}),
            ...paymentUpdate,
          },
          $push: {
            refundHistory: {
              amount: refundAmount,
              provider,
              refundedAt,
              reason: input.reason,
              returnId,
              reference: refundReference ?? '',
            },
            statusHistory: {
              status: nextStatus ?? 'paid',
              at: refundedAt,
              note: allItemsRefunded
                ? 'All items returned'
                : 'Return processed',
              actorId: input.createdBy,
              actorEmail: input.createdByEmail,
            },
          },
        },
        { session }
      )
    })
  } finally {
    await session.endSession()
  }

  for (const entry of restockAudit) {
    await recordInventoryAdjustment({
      ...entry,
      reason: 'Return restock',
      actorId: input.createdBy,
      actorEmail: input.createdByEmail,
    })
  }

  try {
    const creditNote = await createInvoiceForOrder(input.orderId, 'credit_note', {
      eventId: returnId,
      reason: 'return',
      lines: toCreditNoteLines(lines),
      shippingPrice: shippingAmount,
      refundedAmount: refundAmount,
      notes: overrideReason,
    })
    await queueZatcaForInvoice(String(creditNote._id))
  } catch (error) {
    logger.error(
      'Credit note creation failed (the invoice page retries):',
      error instanceof Error ? error.message : 'Unknown error'
    )
  }

  try {
    const notificationOrder = await Order.findById(input.orderId).populate<{
      user: { _id: string; email: string; name: string }
    }>('user', '_id name email')
    if (notificationOrder?.user?.email)
      await sendReturnConfirmationEmail({
        order: notificationOrder as unknown as OrderWithUser,
        refundAmount,
      })
  } catch (error) {
    logger.error(
      'Refund saved, but return email failed:',
      error instanceof Error ? error.message : 'Unknown error'
    )
  }

  const updatedOrder = (await Order.findById(input.orderId)) ?? order
  return {
    order: updatedOrder,
    returnId,
    refundAmount,
    refundedAmount,
    provider,
    fullyRefunded,
  }
}

/**
 * Cancel an unpaid order, or cancel + refund a paid order. Paid orders are
 * only cancelled after the gateway confirms the refund (or the admin records a
 * manual refund), and stock/sales are restored exactly once in a transaction.
 *
 * Cancellation is a seller-side path: every item and the shipping are refunded
 * regardless of the product return policy.
 */
export async function cancelOrderById(
  orderId: string,
  reason?: string,
  options: { manualReference?: string; createdBy?: string; createdByEmail?: string } = {}
) {
  await connectToDatabase()

  if (reason && reason.trim().length > 500)
    throw new Error('Cancellation reason is too long')

  const order = await Order.findById(orderId)
  if (!order) throw new Error('Order not found')
  if (order.isCancelled)
    return {
      order,
      alreadyCancelled: true,
      refundedAmount: order.refundedAmount ?? 0,
    }
  if (order.isDelivered)
    throw new Error('Delivered orders cannot be cancelled')
  if (order.shipment?.status === 'in_transit')
    throw new Error(
      'In-transit orders cannot be cancelled. Mark the shipment returned first.'
    )

  const wasPaid = order.isPaid
  const previousRefunded = round2(order.refundedAmount ?? 0)
  const remaining = round2(order.totalPrice - previousRefunded)
  let refundedAmount = previousRefunded
  let refundedAt: Date | undefined
  let provider: RefundProvider = 'Manual'
  let paymentStatus: string | undefined

  if (wasPaid && remaining > 0) {
    if (order.paymentMethod === 'Moyasar' && previousRefunded <= 0) {
      assertMoyasarOrder(order)
      if (!order.recoveryRefundKey)
        await checkRestockTargets(order.items.filter(item => remainingRestockQuantity(item) > 0))
      const paymentId = getMoyasarPaymentId(order)
      let payment = await fetchMoyasarPayment(paymentId)

      if (payment.status === 'authorized') {
        payment = await voidMoyasarPayment(paymentId)
        refundedAmount = previousRefunded
      } else if (isMoyasarRefundable(payment.status)) {
        const remainingHalalas = payment.amount - (payment.refunded ?? 0)
        if (remainingHalalas > 0) {
          payment = await refundMoyasarPayment(paymentId)
        }
        refundedAmount = round2((payment.refunded ?? 0) / 100)
        refundedAt = new Date()
        provider = 'Moyasar'
        paymentStatus =
          refundedAmount >= payment.amount / 100 ? 'refunded' : payment.status
      } else if (payment.status === 'refunded') {
        const remainingHalalas = payment.amount - (payment.refunded ?? 0)
        if (remainingHalalas > 0)
          throw new Error(
            'This payment was partially refunded. Record the remaining cancellation refund manually.'
          )
        refundedAmount = round2((payment.refunded ?? 0) / 100)
        refundedAt = new Date()
        provider = 'Moyasar'
        paymentStatus = 'refunded'
      } else {
        throw new Error(`Payment cannot be cancelled (status: ${payment.status})`)
      }
    } else {
      // COD, Stripe, PayPal, or a second refund on a Moyasar payment: record the
      // refund as manual. The money is returned outside the gateway.
      if (!options.manualReference?.trim())
        throw new Error(
          'A manual refund reference is required before cancelling a paid order.'
        )
      refundedAmount = round2(order.totalPrice)
      refundedAt = new Date()
      provider = 'Manual'
    }
  }

  const now = refundedAt ?? new Date()
  const session = await mongoose.connection.startSession()
  let alreadyCancelled = false
  let releasedHold: Awaited<ReturnType<typeof releaseOrderHold>> = null
  const restockAudit: {
    product: string
    productName: string
    variantId?: string
    sku?: string
    variantLabel?: string
    previousStock: number
    newStock: number
    quantityChange: number
    source: 'return_restocked' | 'order_cancelled'
    orderId: string
    returnId?: string
  }[] = []

  try {
    await session.withTransaction(async () => {
      restockAudit.length = 0
      const fresh = await Order.findById(orderId).session(session)
      if (!fresh) throw new Error('Order not found')

      releasedHold = null
      if (fresh.isCancelled) {
        alreadyCancelled = true
        return
      }
      if (fresh.shipment?.status === 'in_transit')
        throw new Error('In-transit orders cannot be cancelled. Mark the shipment returned first.')
      if (fresh.isDelivered)
        throw new Error('Delivered orders cannot be cancelled')
      if (fresh.isPaid !== wasPaid)
        throw new Error(
          'The order payment state changed. Reload and try again.'
        )

      // Recovery orders failed before fulfillment, so their stock was already
      // released/never decremented. Restocking on cancellation would create
      // phantom inventory.
      const skipRestock = !!fresh.recoveryRefundKey
      releasedHold = await releaseOrderHold(String(fresh._id), wasPaid, session)

      if (wasPaid && !skipRestock) {
        for (const item of fresh.items) {
          const restockQuantity = remainingRestockQuantity(item)
          if (restockQuantity <= 0) continue

          // Claim the line atomically. A dashboard refund may already have
          // restocked it, and a concurrent webhook must not restock the same
          // units again.
          const claimed = await Order.findOneAndUpdate(
            {
              _id: fresh._id,
              items: {
                $elemMatch: {
                  clientId: item.clientId,
                  $or: [
                    { restockedQuantity: { $exists: false } },
                    { restockedQuantity: { $lt: item.quantity } },
                  ],
                },
              },
            },
            { $set: { 'items.$.restockedQuantity': item.quantity } },
            { returnDocument: 'after', session }
          )
          if (!claimed) continue

          const increment = {
            countInStock: restockQuantity,
            numSales: -restockQuantity,
            ...(item.variantId
              ? { 'variants.$.countInStock': restockQuantity }
              : {}),
          }
          const product = await Product.findOneAndUpdate(
            item.variantId
              ? { _id: item.product, 'variants.id': item.variantId }
              : { _id: item.product },
            { $inc: increment },
            { returnDocument: 'after', session }
          )
          if (!product) throw new Error('Cannot restock a missing product or variant')
          const variant = item.variantId
            ? product.variants?.find((entry) => entry.id === item.variantId)
            : undefined
          const newStock = variant
            ? variant.countInStock
            : product.countInStock
          restockAudit.push({
            product: String(product._id),
            productName: product.name,
            variantId: variant?.id,
            sku: variant?.sku,
            variantLabel: variant
              ? [variant.size, variant.color].filter(Boolean).join(' / ')
              : '',
            previousStock: newStock - restockQuantity,
            newStock,
            quantityChange: restockQuantity,
            source: 'order_cancelled',
            orderId: String(fresh._id),
          })
        }
        const previouslyRefunded = fresh.refundedAmount ?? 0
        if (refundedAmount > previouslyRefunded) {
          await Order.updateOne(
            { _id: fresh._id },
            {
              $set: {
                refundedAmount,
                refundedAt: now,
                shippingRefunded: true,
                ...(provider === 'Moyasar'
                  ? {
                      paymentResult: {
                        id:
                          fresh.paymentResult?.id ??
                          fresh.moyasarPaymentId,
                        status:
                          paymentStatus ??
                          fresh.paymentResult?.status,
                        email_address:
                          fresh.paymentResult?.email_address ?? '',
                        pricePaid:
                          fresh.paymentResult?.pricePaid ??
                          fresh.totalPrice.toFixed(2),
                      },
                    }
                  : {}),
              },
              $push: {
                refundHistory: {
                  amount: refundedAmount - previouslyRefunded,
                  provider,
                  refundedAt: now,
                  reason: 'cancellation',
                  reference: options.manualReference?.trim() || 'manual',
                },
              },
            },
            { session }
          )
        }
      }

      await Order.updateOne(
        { _id: fresh._id },
        {
          $set: {
            isCancelled: true,
            cancelledAt: new Date(),
            cancelReason: reason?.trim() || undefined,
            status: 'cancelled',
          },
          $push: {
            statusHistory: {
              status: 'cancelled',
              at: new Date(),
              note: reason?.trim() || 'Cancelled',
              actorId: options.createdBy,
              actorEmail: options.createdByEmail,
            },
          },
        },
        { session }
      )
    })
  } finally {
    await session.endSession()
  }

  for (const entry of restockAudit) {
    await recordInventoryAdjustment({
      ...entry,
      reason: reason?.trim() || 'Order cancelled',
      actorId: options.createdBy,
      actorEmail: options.createdByEmail,
    })
  }

  await auditReleasedHold(releasedHold)

  const cancellationRefundDelta = round2(refundedAmount - previousRefunded)
  if (cancellationRefundDelta > 0) {
    try {
      const cancellationOrder = await Order.findById(orderId).lean()
      if (cancellationOrder) {
        const lines = calculateCancellationLines(cancellationOrder.items, {
          taxInclusive: cancellationOrder.taxInclusive ?? true,
          taxRate: cancellationOrder.taxRate ?? 0.15,
        })
        const shippingStillRefundable =
          !(order.shippingRefunded ?? false) &&
          order.shippingPrice + (order.codFee ?? 0) > 0
        const shippingAmount = shippingStillRefundable
          ? round2(order.shippingPrice + (order.codFee ?? 0))
          : 0
        const lineTotal = round2(
          lines.reduce((sum, line) => sum + line.grossAmount, 0) +
            shippingAmount
        )
        const linesMatchRefund =
          lineTotal === cancellationRefundDelta

        const creditNote = await createInvoiceForOrder(
          orderId,
          'credit_note',
          linesMatchRefund
            ? {
                eventId: `cancel:${String(orderId)}`,
                reason: 'cancellation',
                lines: toCreditNoteLines(lines),
                shippingPrice: shippingAmount,
                refundedAmount: cancellationRefundDelta,
                notes: reason?.trim() || undefined,
              }
            : {
                eventId: `cancel:${String(orderId)}`,
                reason: 'cancellation',
                refundedAmount: cancellationRefundDelta,
                notes: reason?.trim() || undefined,
              }
        )
        await queueZatcaForInvoice(String(creditNote._id))
      }
    } catch (error) {
      logger.error(
        'Credit note creation failed (the invoice page retries):',
        error instanceof Error ? error.message : 'Unknown error'
      )
    }
  }

  const cancelledOrder = await Order.findById(orderId)
  return {
    order: cancelledOrder ?? order,
    alreadyCancelled,
    refundedAmount,
  }
}

/**
 * Restock the units of a fully refunded order that have not been restocked
 * yet. Dashboard refunds (e.g. a refund issued in the Moyasar dashboard)
 * bypass the normal return/cancel pipelines, so without this the stock stays
 * decremented forever. Idempotent per line via `items[].restockedQuantity`,
 * which makes it safe to call on webhook retries and after a return.
 */
export async function restockFullyRefundedOrder(orderId: string) {
  await connectToDatabase()
  const session = await mongoose.connection.startSession()
  const restockAudit: {
    product: string
    productName: string
    variantId?: string
    sku?: string
    variantLabel?: string
    previousStock: number
    newStock: number
    quantityChange: number
    source: 'return_restocked'
    orderId: string
  }[] = []

  try {
    await session.withTransaction(async () => {
      restockAudit.length = 0
      const order = await Order.findById(orderId).session(session)
      if (!order) return

      // A fulfillment-recovery refund means the order never received stock.
      // Dashboard refunds / retries must not restock it.
      if (order.recoveryRefundKey) return

      for (const item of order.items) {
        const remaining = remainingRestockQuantity(item)
        if (remaining <= 0) continue

        // Claim the line atomically so a concurrent webhook/return cannot
        // restock the same units twice.
        const claimed = await Order.findOneAndUpdate(
          {
            _id: order._id,
            items: {
              $elemMatch: {
                clientId: item.clientId,
                $or: [
                  { restockedQuantity: { $exists: false } },
                  { restockedQuantity: { $lt: item.quantity } },
                ],
              },
            },
          },
          { $set: { 'items.$.restockedQuantity': item.quantity } },
          { returnDocument: 'after', session }
        )
        if (!claimed) continue

        const product = await Product.findOneAndUpdate(
          item.variantId
            ? { _id: item.product, 'variants.id': item.variantId }
            : { _id: item.product },
          {
            $inc: {
              countInStock: remaining,
              numSales: -remaining,
              ...(item.variantId
                ? { 'variants.$.countInStock': remaining }
                : {}),
            },
          },
          { returnDocument: 'after', session }
        )
        if (!product) throw new Error('Cannot restock a missing product or variant')

        const variant = item.variantId
          ? product.variants?.find((entry) => entry.id === item.variantId)
          : undefined
        const newStock = variant ? variant.countInStock : product.countInStock
        restockAudit.push({
          product: String(product._id),
          productName: product.name,
          variantId: variant?.id,
          sku: variant?.sku,
          variantLabel: variant
            ? [variant.size, variant.color].filter(Boolean).join(' / ')
            : '',
          previousStock: newStock - remaining,
          newStock,
          quantityChange: remaining,
          source: 'return_restocked',
          orderId,
        })
      }
    })
  } finally {
    await session.endSession()
  }

  for (const entry of restockAudit) {
    await recordInventoryAdjustment({
      ...entry,
      reason: 'Full refund restocked',
    })
  }
}
