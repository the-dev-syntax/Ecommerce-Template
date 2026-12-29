import { logger } from '@/lib/logger'
import { maintenanceDenial, checkMaintenance } from '@/lib/cron-auth'
import { NextRequest, NextResponse } from 'next/server'

import { retryPendingPaymentRecoveries } from '@/lib/orders/payment-recovery'
import { reconcilePayPalPayments } from '@/lib/orders/paypal-reconciliation'

export const HEAD = checkMaintenance

export async function GET(req: NextRequest) {
  const denial = maintenanceDenial(req)
  if (denial) return denial

  const results = await retryPendingPaymentRecoveries()
  const recoveryFailures = results.filter(
    ({ outcome }) => outcome === 'retry' || outcome === 'manual_review'
  ).length
  let paypalResults: Awaited<ReturnType<typeof reconcilePayPalPayments>> = []
  try {
    paypalResults = await reconcilePayPalPayments()
  } catch (error) {
    logger.error(
      'PayPal reconciliation failed:',
      error instanceof Error ? error.name : 'Unknown error'
    )
    return NextResponse.json(
      { error: 'PayPal reconciliation failed', recoveryFailures, retried: results.length },
      { status: 503 }
    )
  }
  // The provider loop reports individual failures without throwing.
  const paypalFailures = paypalResults.filter(
    ({ outcome }) => outcome === 'error'
  ).length
  const failed = recoveryFailures + paypalFailures
  return NextResponse.json(
    {
      failed,
      recoveryFailures,
      paypalFailures,
      retried: results.length,
      results,
      paypalReconciled: paypalResults.length,
      paypalResults,
    },
    { status: failed ? 503 : 200 }
  )
}
