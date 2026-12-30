import { NextResponse } from 'next/server'
import { maintenanceDenial } from '@/lib/cron-auth'
import { logger } from '@/lib/logger'
import { beginRun, finishRun } from './runs'
import type { Job } from './status'

export function maintenanceHandler(job: Job, execute: () => Promise<Response>) {
  return async (request: Request) => {
    const denied = maintenanceDenial(request)
    if (denied) return denied
    const fail = () => NextResponse.json({ error: 'Maintenance unavailable' }, {
      status: 503, headers: { 'Cache-Control': 'no-store' },
    })
    try {
      const id = await beginRun(job)
      if (!id) return NextResponse.json({ error: 'Already running' }, { status: 409 })
      let response: Response
      try {
        response = await execute()
      } catch {
        response = fail()
      }
      const status = response.status
      await finishRun(job, id, status)
      logger[status === 200 ? 'info' : 'error']('Maintenance completed', { job, id, status })
      response.headers.set('Cache-Control', 'no-store')
      response.headers.set('X-Maintenance-Job', job)
      return response
    } catch {
      logger.error('Maintenance recording unavailable', { job })
      return fail()
    }
  }
}
