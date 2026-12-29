import { maintenanceDenial, checkMaintenance } from '@/lib/cron-auth'
import { NextRequest, NextResponse } from 'next/server'

import { processZatcaQueue } from '@/lib/zatca/service'

export const HEAD = checkMaintenance

export async function GET(req: NextRequest) {
  const denial = maintenanceDenial(req)
  if (denial) return denial

  await processZatcaQueue()
  return NextResponse.json({ ok: true })
}
