import { maintenanceHandler } from '@/lib/maintenance/handler'
import { NextResponse } from 'next/server'

import { checkMaintenance } from '@/lib/cron-auth'
import { reconcileInventory } from '@/lib/inventory/reconciliation-service'
import { logger } from '@/lib/logger'

export const HEAD = checkMaintenance

export const GET = maintenanceHandler('inventory-reconciliation', async () => {
  try {
    const report = await reconcileInventory()
    if (!report.healthy) {
      logger.error('Inventory reconciliation drift detected', {
        summary: report.summary,
        issues: report.issues.slice(0, 50),
      })
      return NextResponse.json(
        {
          healthy: false,
          summary: report.summary,
          issues: report.issues.slice(0, 100),
        },
        { status: 503 }
      )
    }
    logger.info('Inventory reconciliation healthy', report.summary)
    return NextResponse.json({ healthy: true, summary: report.summary })
  } catch (error) {
    logger.error(
      'Inventory reconciliation failed:',
      error instanceof Error ? error.name : 'Unknown error'
    )
    return NextResponse.json(
      { error: 'Inventory reconciliation failed' },
      { status: 503 }
    )
  }
})
