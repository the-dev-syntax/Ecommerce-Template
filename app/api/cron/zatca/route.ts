import { maintenanceHandler } from '@/lib/maintenance/handler'
import { checkMaintenance } from '@/lib/cron-auth'
import { NextResponse } from 'next/server'

import { processZatcaQueue } from '@/lib/zatca/service'

export const HEAD = checkMaintenance

export const GET = maintenanceHandler('zatca', async () => {
  const outcome = await processZatcaQueue()
  const ok = outcome === 'complete'
  return NextResponse.json({ ok, outcome }, { status: ok ? 200 : 503 })
})
