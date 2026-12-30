import { maintenanceHandler } from '@/lib/maintenance/handler'
import { checkMaintenance } from '@/lib/cron-auth'
import { NextResponse } from 'next/server'

import { releaseExpiredReservations } from '@/lib/orders/stock-reservations'

export const HEAD = checkMaintenance

export const GET = maintenanceHandler('stock-reservations', async () => {
  const released = await releaseExpiredReservations()
  return NextResponse.json({ released })
})
