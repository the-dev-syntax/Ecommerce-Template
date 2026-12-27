import { NextResponse } from 'next/server'

import { getSetting } from '@/lib/actions/setting.actions'

export const dynamic = 'force-dynamic'

/**
 * Lightweight public status endpoint used by the middleware maintenance gate.
 * It exposes only the maintenance flag (never settings or secrets).
 */
export async function GET() {
  try {
    const setting = await getSetting()
    return NextResponse.json(
      { maintenance: Boolean(setting.common.isMaintenanceMode) },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch {
    // If the database/settings cannot be read, do not take the storefront down.
    return NextResponse.json(
      { maintenance: false },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
