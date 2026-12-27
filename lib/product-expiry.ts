import { parseDateParam } from './utils'

const DAY_MS = 24 * 60 * 60 * 1000

export type ProductExpiryStatus =
  | 'not_applicable'
  | 'valid'
  | 'expiring_soon'
  | 'expired'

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
  const warningDays = options.warningDays ?? 30
  if (expiry.getTime() - now.getTime() <= warningDays * DAY_MS) {
    return 'expiring_soon'
  }
  return 'valid'
}

export function isProductExpired(
  expiryDate: Date | string | null | undefined,
  now: Date = new Date()
): boolean {
  return getProductExpiryStatus(expiryDate, { now }) === 'expired'
}
