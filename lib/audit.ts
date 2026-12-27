import { logger } from '@/lib/logger'
import 'server-only'

import { connectToDatabase } from '@/lib/db'
import AuditLog from '@/lib/db/models/audit-log.model'

const SENSITIVE_KEY = /pass|secret|token|otp|twofactor|recovery/i

/**
 * Strip credentials/secrets from audit snapshots. Audit rows are for admin
 * accountability, never a second copy of secrets or authentication material.
 */
export function redactAuditValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[truncated]'
  if (value === null || value === undefined) return value
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((entry) => redactAuditValue(entry, depth + 1))
  }
  if (typeof value === 'object') {
    const output: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(
      value as Record<string, unknown>
    )) {
      if (SENSITIVE_KEY.test(key)) continue
      output[key] = redactAuditValue(entry, depth + 1)
    }
    return output
  }
  if (typeof value === 'string' && value.length > 2000) {
    return `${value.slice(0, 2000)}…`
  }
  return value
}

export async function logAdminAudit(input: {
  actor: { id?: string | null; email?: string | null } | null | undefined
  action: string
  entityType: string
  entityId?: string
  before?: unknown
  after?: unknown
  metadata?: Record<string, unknown>
}) {
  try {
    if (!input.actor?.id) return
    await connectToDatabase()
    await AuditLog.create({
      actorId: input.actor.id,
      actorEmail: input.actor.email ?? '',
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? '',
      before:
        input.before === undefined ? undefined : redactAuditValue(input.before),
      after: input.after === undefined ? undefined : redactAuditValue(input.after),
      metadata:
        input.metadata === undefined
          ? undefined
          : (redactAuditValue(input.metadata) as Record<string, unknown>),
    })
  } catch (error) {
    // Auditing must never undo a successful business operation, but the
    // failure should be visible in server logs.
    logger.error(
      'Admin audit log write failed:',
      error instanceof Error ? error.name : 'Unknown error'
    )
  }
}
