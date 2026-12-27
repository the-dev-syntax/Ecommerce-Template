import { logger } from '@/lib/logger'
import crypto from 'crypto'
import mongoose from 'mongoose'
import { NextRequest, NextResponse } from 'next/server'

import { connectToDatabase } from '@/lib/db'
import Order from '@/lib/db/models/order.model'
import {
  recoverCapturedPayment,
  RecoveryRetryError,
} from '@/lib/orders/payment-recovery'
import { fulfillOrder } from '@/lib/orders/fulfill-order'
import {
  attachPaymentEventOrder,
  beginPaymentEvent,
  finishPaymentEvent,
} from '@/lib/payments/events'
import { paypal, type PayPalCapture, type PayPalWebhookEvent } from '@/lib/paypal'
import { round2 } from '@/lib/utils'

function header(req: NextRequest, name: string) {
  return req.headers.get(name) ?? ''
}

async function findOrderForCapture(capture: PayPalCapture) {
  const candidateOrderId = capture.custom_id
  if (candidateOrderId && mongoose.isValidObjectId(candidateOrderId)) {
    const byId = await Order.findById(candidateOrderId)
    if (byId) return byId
  }

  const paypalOrderId =
    capture.supplementary_data?.related_ids?.order_id || ''
  if (paypalOrderId) {
    const byPaypalOrder = await Order.findOne({
      $or: [
        { paypalOrderId },
        { 'paymentResult.id': paypalOrderId },
        { paypalCaptureId: capture.id },
      ],
    })
    if (byPaypalOrder) return byPaypalOrder
  }

  return Order.findOne({
    $or: [{ paypalCaptureId: capture.id }, { 'paymentResult.id': capture.id }],
  })
}

async function handleCaptureCompleted(
  event: PayPalWebhookEvent,
  paymentEventId: string
) {
  const capture = event.resource
  if (!capture?.id) {
    return { status: 'ignored' as const, message: 'Missing capture id' }
  }

  await connectToDatabase()
  const order = await findOrderForCapture(capture)
  if (!order) {
    return { status: 'ignored' as const, message: 'Order not found' }
  }

  const orderId = String(order._id)
  await attachPaymentEventOrder(paymentEventId, orderId)

  if (!/^paypal$/i.test(order.paymentMethod)) {
    return { status: 'ignored' as const, message: 'Order is not a PayPal order' }
  }

  const amountPaid = round2(Number(capture.amount?.value ?? 0))
  const currency = String(capture.amount?.currency_code ?? '').toUpperCase()
  if (!(amountPaid > 0)) {
    return { status: 'ignored' as const, message: 'Capture amount is missing' }
  }

  const expectedAmount = round2(order.totalPrice)
  const expectedCurrency = (order.currency || 'USD').toUpperCase()
  if (
    Math.abs(amountPaid - expectedAmount) > 0.01 ||
    currency !== expectedCurrency
  ) {
    return {
      status: 'ignored' as const,
      message: 'Capture amount/currency does not match the order',
    }
  }

  const email = order.paymentResult?.email_address ?? ''

  // A capture on a cancelled order is real money: start the idempotent refund
  // recovery path instead of dropping it.
  if (order.isCancelled) {
    await Order.updateOne(
      { _id: orderId },
      {
        $set: {
          paypalOrderId: order.paypalOrderId || order.paymentResult?.id,
          paypalCaptureId: capture.id,
        },
      }
    )
    const recovery = await recoverCapturedPayment({
      orderId,
      provider: order.paymentMethod,
      paymentId: capture.id,
      amountPaid,
      currency,
      email,
      reason: 'PayPal capture received after the order was cancelled',
    })
    if (recovery.outcome === 'retry') {
      throw new RecoveryRetryError('Cancelled-order refund needs a retry')
    }
    return {
      status: 'processed' as const,
      message: `Cancelled-order payment handled: ${recovery.outcome}`,
    }
  }

  if (order.isPaid) {
    if (order.paypalCaptureId === capture.id) {
      return {
        status: 'ignored' as const,
        message: 'Duplicate capture for the recorded payment',
      }
    }

    // A second capture for an already-paid order is a duplicate charge. Refund
    // only that capture; the order's paid state must not change.
    const alreadyRecorded = order.refundHistory?.some(
      (entry) => entry.reference === capture.id
    )
    if (alreadyRecorded) {
      return {
        status: 'ignored' as const,
        message: 'Duplicate capture already refunded',
      }
    }

    try {
      const requestId = crypto
        .createHash('sha256')
        .update(`duplicate:${orderId}:${capture.id}`)
        .digest('hex')
        .slice(0, 38)
      await paypal.refundCapture(capture.id, amountPaid, currency, requestId)
      await Order.updateOne(
        { _id: orderId, 'refundHistory.reference': { $ne: capture.id } },
        {
          $push: {
            refundHistory: {
              amount: amountPaid,
              provider: 'PayPal',
              refundedAt: new Date(),
              reason: 'Duplicate capture refunded',
              reference: capture.id,
            },
            statusHistory: {
              status: order.status ?? 'paid',
              at: new Date(),
              note: `Duplicate PayPal capture ${capture.id} refunded`,
            },
          },
        }
      )
    } catch (error) {
      await Order.updateOne(
        { _id: orderId },
        {
          $set: {
            isDisputed: true,
            disputeStatus: 'duplicate_capture_refund_failed',
            disputedAt: new Date(),
          },
          $push: {
            statusHistory: {
              status: order.status ?? 'paid',
              at: new Date(),
              note: `Duplicate PayPal capture ${capture.id} refund failed`,
            },
          },
        }
      )
      throw error
    }

    return { status: 'processed' as const, message: 'Duplicate capture refunded' }
  }

  // Persist the capture reference before fulfillment so a retry or the
  // reconciliation cron reuses it and can never capture a second time.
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
          status: capture.status ?? 'COMPLETED',
          email_address: email,
          pricePaid: amountPaid.toFixed(2),
        },
      },
    }
  )

  await fulfillOrder({
    orderId,
    provider: order.paymentMethod,
    paymentId: capture.id,
    amountPaid,
    currency,
    email,
    status: capture.status ?? 'COMPLETED',
  })

  return { status: 'processed' as const, message: 'Capture reconciled' }
}

export async function POST(req: NextRequest) {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID
  if (!webhookId) {
    logger.error('PayPal webhook id is not configured')
    return new NextResponse('Webhook not configured', { status: 503 })
  }

  const rawBody = await req.text()
  let event: PayPalWebhookEvent
  try {
    event = JSON.parse(rawBody) as PayPalWebhookEvent
  } catch {
    return new NextResponse('Invalid JSON', { status: 400 })
  }
  if (!event?.id || !event.event_type) {
    return new NextResponse('Invalid payload', { status: 400 })
  }

  const authAlgo = header(req, 'paypal-auth-algo')
  const certUrl = header(req, 'paypal-cert-url')
  const transmissionId = header(req, 'paypal-transmission-id')
  const transmissionSig = header(req, 'paypal-transmission-sig')
  const transmissionTime = header(req, 'paypal-transmission-time')
  if (
    !authAlgo ||
    !certUrl ||
    !transmissionId ||
    !transmissionSig ||
    !transmissionTime
  ) {
    return new NextResponse('Missing signature headers', { status: 400 })
  }

  let verified = false
  try {
    verified = await paypal.verifyWebhookSignature({
      authAlgo,
      certUrl,
      transmissionId,
      transmissionSig,
      transmissionTime,
      webhookEvent: event,
      webhookId,
    })
  } catch (error) {
    logger.error(
      'PayPal webhook verification failed:',
      error instanceof Error ? error.name : 'Unknown error'
    )
    return new NextResponse('Signature verification failed', { status: 400 })
  }
  if (!verified) {
    return new NextResponse('Invalid signature', { status: 400 })
  }

  let paymentEventId = ''
  try {
    const recorded = await beginPaymentEvent({
      provider: 'paypal',
      eventId: event.id,
      type: event.event_type,
    })
    if (recorded.duplicate) {
      return NextResponse.json({ received: true, duplicate: true })
    }
    paymentEventId = String(recorded.event._id)

    if (event.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
      const result = await handleCaptureCompleted(event, paymentEventId)
      await finishPaymentEvent(paymentEventId, result.status, result.message)
      return NextResponse.json({ received: true, status: result.status })
    }

    await finishPaymentEvent(
      paymentEventId,
      'ignored',
      `Event ${event.event_type} acknowledged`
    )
    return NextResponse.json({ received: true })
  } catch (error) {
    await finishPaymentEvent(
      paymentEventId,
      'failed',
      error instanceof Error ? error.message : 'Unknown error'
    )
    logger.error(
      'PayPal webhook processing failed:',
      error instanceof Error ? error.name : 'Unknown error'
    )
    // 500 tells PayPal to retry and lets beginPaymentEvent re-claim the failed
    // event on the next delivery.
    return new NextResponse('Webhook processing failed', { status: 500 })
  }
}
