import { maintenanceDenial, checkMaintenance } from '@/lib/cron-auth'
import { NextRequest, NextResponse } from 'next/server'

import { releaseExpiredReservations } from '@/lib/orders/stock-reservations'

export const HEAD = checkMaintenance

export async function GET(req: NextRequest) {
  const denial = maintenanceDenial(req)
  if (denial) return denial

  const released = await releaseExpiredReservations()
  return NextResponse.json({ released })
}
