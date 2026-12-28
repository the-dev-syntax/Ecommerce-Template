import { logger } from '@/lib/logger'
import crypto from 'crypto'
import { NextRequest, NextResponse } from 'next/server'

import { retryPendingPaymentRecoveries } from '@/lib/orders/payment-recovery'
import { reconcilePayPalPayments } from '@/lib/orders/paypal-reconciliation'

function timingSafeEqual(a: string, b: string) {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && crypto.timingSafeEqual(left, right)
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) {
    return NextResponse.json(
      { error: 'CRON_SECRET is not configured' },
      { status: 503 }
    )
  }
  if (
    !timingSafeEqual(
      req.headers.get('authorization') ?? '',
      `Bearer ${secret}`
    )
  ) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const results = await retryPendingPaymentRecoveries()
  let paypalResults: Awaited<ReturnType<typeof reconcilePayPalPayments>> = []
  try {
    paypalResults = await reconcilePayPalPayments()
  } catch (error) {
    logger.error(
      'PayPal reconciliation failed:',
      error instanceof Error ? error.name : 'Unknown error'
    )
    return NextResponse.json(
      { error: 'PayPal reconciliation failed', retried: results.length },
      { status: 503 }
    )
  }
  return NextResponse.json({
    retried: results.length,
    results,
    paypalReconciled: paypalResults.length,
    paypalResults,
  })
}
