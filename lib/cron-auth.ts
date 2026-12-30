import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'

export function maintenanceDenial(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret?.trim())
    return NextResponse.json(
      { error: 'CRON_SECRET is not configured' },
      { status: 503 }
    )
  const expected = Buffer.from('Bearer ' + secret)
  const supplied = Buffer.from(request.headers.get('authorization') ?? '')
  if (
    expected.length !== supplied.length ||
    !timingSafeEqual(expected, supplied)
  )
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return null
}

// HEAD only checks configuration and authorization. Never start a job here.
export function checkMaintenance(request: Request) {
  return new NextResponse(null, {
    status: maintenanceDenial(request)?.status ?? 204,
    headers: { 'Cache-Control': 'no-store' },
  })
}
