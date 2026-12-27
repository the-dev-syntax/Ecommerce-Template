import { connectToDatabase } from '@/lib/db'
import Order from '@/lib/db/models/order.model'
import { fulfillOrder } from '@/lib/orders/fulfill-order'
import { recoverCapturedPayment } from '@/lib/orders/payment-recovery'
import {
  firstPayPalCapture,
  paypal,
  type PayPalCapture,
  type PayPalOrderResponse,
} from '@/lib/paypal'
import { round2 } from '@/lib/utils'

export type PayPalReconciliationResult = {
  orderId: string
  outcome: string
  message: string
}

async function resolveCapture(order: {
  paypalCaptureId?: string
  paypalOrderId?: string
  paymentResult?: { id?: string }
}): Promise<PayPalCapture | null> {
  if (order.paypalCaptureId) {
    try {
      return (await paypal.getCapture(order.paypalCaptureId)) as PayPalCapture
    } catch (error) {
      if ((error as { status?: number }).status !== 404) throw error
    }
  }

  const paypalOrderId = order.paypalOrderId || order.paymentResult?.id
  if (!paypalOrderId) return null
  const paypalOrder = (await paypal.getOrder(
    paypalOrderId
  )) as PayPalOrderResponse
  return firstPayPalCapture(paypalOrder)
}

/**
 * Safety net for crashes/timeouts between a successful PayPal capture and
 * order fulfillment. Finds unpaid PayPal orders with a stored capture/order id,
 * checks the capture with PayPal and fulfils (or refunds a cancelled order)
 * exactly once. Called by the authenticated payment-recovery cron.
 */
export async function reconcilePayPalPayments(limit = 20) {
  await connectToDatabase()
  const cutoff = new Date(Date.now() - 2 * 60 * 1000)

  const orders = await Order.find({
    paymentMethod: { $regex: /^paypal$/i },
    isPaid: { $ne: true },
    createdAt: { $lt: cutoff },
    $and: [
      {
        $or: [
          { paypalCaptureId: { $exists: true, $ne: '' } },
          { paypalOrderId: { $exists: true, $ne: '' } },
          { 'paymentResult.id': { $exists: true, $ne: '' } },
        ],
      },
      {
        $or: [
          { recoveryRefundStatus: { $exists: false } },
          { recoveryRefundStatus: { $nin: ['refunded', 'manual_review'] } },
        ],
      },
    ],
  })
    .sort({ createdAt: 1 })
    .limit(limit)
    .lean()

  const results: PayPalReconciliationResult[] = []

  for (const order of orders) {
    const orderId = String(order._id)
    if (['refunded', 'manual_review'].includes(order.status ?? '')) continue

    try {
      const capture = await resolveCapture(order)
      if (!capture?.id) {
        results.push({
          orderId,
          outcome: 'skipped',
          message: 'No PayPal capture found',
        })
        continue
      }

      if (capture.status !== 'COMPLETED') {
        results.push({
          orderId,
          outcome: 'skipped',
          message: `PayPal capture is ${capture.status ?? 'unknown'}`,
        })
        continue
      }

      const amountPaid = round2(Number(capture.amount?.value ?? 0))
      const currency = String(capture.amount?.currency_code ?? '').toUpperCase()
      const expectedAmount = round2(order.totalPrice)
      const expectedCurrency = (order.currency || 'USD').toUpperCase()
      if (
        !(amountPaid > 0) ||
        Math.abs(amountPaid - expectedAmount) > 0.01 ||
        currency !== expectedCurrency
      ) {
        results.push({
          orderId,
          outcome: 'skipped',
          message: 'PayPal capture amount/currency does not match the order',
        })
        continue
      }

      const email = order.paymentResult?.email_address ?? ''
      await Order.updateOne(
        { _id: orderId },
        {
          $set: {
            paypalOrderId:
              order.paypalOrderId ||
              capture.supplementary_data?.related_ids?.order_id ||
              order.paymentResult?.id,
            paypalCaptureId: capture.id,
            paymentResult: {
              id: capture.id,
              status: 'COMPLETED',
              email_address: email,
              pricePaid: amountPaid.toFixed(2),
            },
          },
        }
      )

      if (order.isCancelled) {
        const recovery = await recoverCapturedPayment({
          orderId,
          provider: order.paymentMethod,
          paymentId: capture.id,
          amountPaid,
          currency,
          email,
          reason: 'PayPal capture reconciled for a cancelled order',
        })
        results.push({
          orderId,
          outcome: `recovery_${recovery.outcome}`,
          message: recovery.message,
        })
        continue
      }

      const fulfillment = await fulfillOrder({
        orderId,
        provider: order.paymentMethod,
        paymentId: capture.id,
        amountPaid,
        currency,
        email,
        status: 'COMPLETED',
      })
      results.push({
        orderId,
        outcome: fulfillment.alreadyPaid ? 'already_paid' : 'fulfilled',
        message: 'PayPal capture reconciled',
      })
    } catch (error) {
      results.push({
        orderId,
        outcome: 'error',
        message:
          error instanceof Error ? error.message : 'PayPal reconciliation failed',
      })
    }
  }

  return results
}
