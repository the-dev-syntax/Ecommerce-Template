import { logger } from '@/lib/logger'
import { NextResponse } from 'next/server'
import mongoose from 'mongoose'

import { connectToDatabase } from '@/lib/db'

export const dynamic = 'force-dynamic'

/**
 * Uptime/readiness probe. Returns 200 only when the database answers a ping.
 * Never include secrets, connection strings or environment values.
 */
export async function GET() {
  const startedAt = Date.now()
  try {
    await connectToDatabase()
    if (!mongoose.connection.db) throw new Error('Database is not connected')
    await mongoose.connection.db.admin().ping()

    return NextResponse.json(
      {
        status: 'ok',
        database: 'up',
        version: process.env.VERCEL_GIT_COMMIT_SHA || 'development',
        environment: process.env.VERCEL_ENV || process.env.NODE_ENV,
        latencyMs: Date.now() - startedAt,
        timestamp: new Date().toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch {
    logger.error('Health check failed: database ping failed')
    return NextResponse.json(
      {
        status: 'error',
        database: 'down',
        timestamp: new Date().toISOString(),
      },
      { status: 503, headers: { 'Cache-Control': 'no-store' } }
    )
  }
}
