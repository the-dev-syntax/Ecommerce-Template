import { parseDateParam } from './utils'

const DAY_MS = 24 * 60 * 60 * 1000

export const EXPIRY_WARNING_DAYS = 30

export type ProductExpiryStatus =
  | 'not_applicable'
  | 'valid'
  | 'expiring_soon'
  | 'expired'

export type ProductExpiryAlertStatus = 'expired' | 'expiring_soon'

export type ProductExpiryAlert<
  T extends { expiryDate?: Date | string | null } = {
    expiryDate?: Date | string | null
  },
> = {
  product: T
  status: ProductExpiryAlertStatus
  expiryDate: Date
}

/**
 * Normalize an admin-entered expiry date to a stored Date.
 * Date-only values (YYYY-MM-DD) are stored at the end of that UTC day so the
 * product stays usable through its expiry date. Empty/null means expiry does
 * not apply (e.g. apparel, watches, gift cards).
 */
export function normalizeExpiryDate(
  value?: Date | string | null
): Date | null {
  if (value === null || value === undefined) return null
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }
  if (typeof value !== 'string') return null
  const raw = value.trim()
  if (!raw) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return parseDateParam(raw, true) ?? null
  }
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/** Format a stored expiry date for an <input type="date"> value. */
export function toDateInputValue(value?: Date | string | null): string {
  const normalized = normalizeExpiryDate(value)
  return normalized ? normalized.toISOString().slice(0, 10) : ''
}

/** Latest expiry timestamp still considered "expiring soon". */
export function getExpiryWarningCutoff(
  now: Date = new Date(),
  warningDays: number = EXPIRY_WARNING_DAYS
): Date {
  return new Date(now.getTime() + warningDays * DAY_MS)
}

/**
 * Internal-only expiry evaluation. Never render expiry dates on public pages.
 */
export function getProductExpiryStatus(
  expiryDate: Date | string | null | undefined,
  options: { now?: Date; warningDays?: number } = {}
): ProductExpiryStatus {
  const expiry = normalizeExpiryDate(expiryDate)
  if (!expiry) return 'not_applicable'
  const now = options.now ?? new Date()
  if (expiry.getTime() < now.getTime()) return 'expired'
  const cutoff = getExpiryWarningCutoff(
    now,
    options.warningDays ?? EXPIRY_WARNING_DAYS
  )
  if (expiry.getTime() <= cutoff.getTime()) return 'expiring_soon'
  return 'valid'
}

export function isProductExpired(
  expiryDate: Date | string | null | undefined,
  now: Date = new Date()
): boolean {
  return getProductExpiryStatus(expiryDate, { now }) === 'expired'
}

/**
 * Internal admin helper: collect products that are expired or expiring soon,
 * with expired items first and earliest expiry first within each group.
 */
export function getExpiryAlerts<
  T extends { expiryDate?: Date | string | null },
>(
  products: T[],
  options: { now?: Date; warningDays?: number } = {}
): {
  alerts: ProductExpiryAlert<T>[]
  expiredCount: number
  expiringSoonCount: number
} {
  const now = options.now ?? new Date()
  const alerts: ProductExpiryAlert<T>[] = []

  for (const product of products) {
    const status = getProductExpiryStatus(product.expiryDate, {
      now,
      warningDays: options.warningDays,
    })
    if (status !== 'expired' && status !== 'expiring_soon') continue
    const expiryDate = normalizeExpiryDate(product.expiryDate)
    if (!expiryDate) continue
    alerts.push({ product, status, expiryDate })
  }

  alerts.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'expired' ? -1 : 1
    return a.expiryDate.getTime() - b.expiryDate.getTime()
  })

  return {
    alerts,
    expiredCount: alerts.filter((alert) => alert.status === 'expired').length,
    expiringSoonCount: alerts.filter(
      (alert) => alert.status === 'expiring_soon'
    ).length,
  }
}

// Keep the availability condition separate from any search $or clauses.
export function publicProductFilter(now = new Date()) {
  return {
    isPublished: true,
    $and: [{ $or: [{ expiryDate: null }, { expiryDate: { $gte: now } }] }],
  }
}
