'use server'

import { auth } from '@/auth'
import { requireAdmin } from '@/lib/access'
import { clampPage } from '@/lib/utils'
import { connectToDatabase } from '@/lib/db'
import AuditLog, { type IAuditLog } from '@/lib/db/models/audit-log.model'

export async function getAuditLogs({
  page = 1,
  limit = 50,
}: {
  page?: number
  limit?: number
} = {}): Promise<{ data: IAuditLog[]; totalPages: number; total: number }> {
  requireAdmin(await auth())
  await connectToDatabase()

  const safeLimit = Math.min(Math.max(limit, 1), 100)
  const safePage = clampPage(page)
  const [logs, total] = await Promise.all([
    AuditLog.find()
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    AuditLog.countDocuments(),
  ])

  return {
    data: JSON.parse(JSON.stringify(logs)) as IAuditLog[],
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    total,
  }
}
