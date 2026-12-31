import { logger } from '@/lib/logger'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import qs from 'query-string'
import { nanoid } from 'nanoid'
import crypto from 'crypto'
import { OtpResult } from '@/types'
import { i18n } from '@/i18n-config'





export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Prefix an in-app path with the locale when it is not the default locale.
 * Use for places that cannot use the next-intl Link/router (redirect() in a
 * server page, plain <form action>, middleware).
 */
export function localizedPath(locale: string, path: string) {
  return locale === i18n.defaultLocale ? path : `/${locale}${path}`
}
// the above came by default with nextjs and tailwind installation.

export const formatNumberWithDecimal = (num: number): string => {
  const [int, decimal] = num.toString().split('.')
  return decimal ? `${int}.${decimal.padEnd(2, '0')}` : int
}


export const escapeRegExp = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const slugify = (text: string): string => {
  return text
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove diacritics
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-') // Spaces to dashes
    .replace(/[^\w\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\-]+/g, '') // Allow Arabic + Latin + dashes
    .replace(/\-\-+/g, '-') // Collapse multiple dashes
    .replace(/^-+|-+$/g, '') // Trim leading/trailing dashes
    .slice(0, 80);
}

// Format an order amount in its own currency. Defaults are kept for callers
// that do not have an order currency available.
export function formatCurrency(
  amount: number,
  currency = 'SAR',
  locale = 'en-US',
  decimals = 2
) {
  return new Intl.NumberFormat(locale, {
    currency,
    style: 'currency',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount)
}

const NUMBER_FORMATTER = new Intl.NumberFormat('en-US')

export function formatNumber(number: number) {
  return NUMBER_FORMATTER.format(number)
}

export const round2 = (num: number) =>
  Math.round((num + Number.EPSILON) * 100) / 100

export const MAX_PAGE_SIZE = 100

// Pagination values arrive from the client, so never trust them as-is.
export const clampPage = (page: unknown): number => {
  const value = Math.floor(Number(page))
  return Number.isFinite(value) && value > 0 ? value : 1
}

export const clampLimit = (limit: unknown, fallback: number): number => {
  const fallbackValue = Math.floor(Number(fallback))
  const safeFallback =
    Number.isFinite(fallbackValue) && fallbackValue > 0
      ? Math.min(fallbackValue, MAX_PAGE_SIZE)
      : 1

  const value = Math.floor(Number(limit))
  if (!Number.isFinite(value) || value < 1) return safeFallback
  return Math.min(value, MAX_PAGE_SIZE)
}

// generate a unique id for each item
export const generateId = () => nanoid()


// 1- zod error , then 2- mongoose validation error ,then 3- mongoDB error for doublicate key , 
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const formatError = (error: any): string => {
  if (error.name === 'ZodError') {
    // Zod 4 exposes `issues`; `errors` only exists on older Zod 3 objects.
    const issues: unknown[] = Array.isArray(error.issues)
      ? error.issues
      : Array.isArray(error.errors)
        ? error.errors
        : error.errors && typeof error.errors === 'object'
          ? Object.values(error.errors)
          : []
    type IssueLike = { message: string; path?: unknown }
    const fieldErrors = issues
      .filter(
        (issue): issue is IssueLike =>
          !!issue &&
          typeof issue === 'object' &&
          typeof (issue as { message?: unknown }).message === 'string'
      )
      .map((issue) => {
        const rawPath = issue.path
        const path = Array.isArray(rawPath)
          ? rawPath.join('.')
          : String(rawPath ?? '')
        return `${path}: ${issue.message}`
      })
    return fieldErrors.join('. ') || 'Invalid input'
  } else if (error.name === 'ValidationError') {
    const fieldErrors = Object.keys(error.errors).map((field) => {
      const errorMessage = error.errors[field].message
      return errorMessage
    })
    return fieldErrors.join('. ')
  } else if (error.code === 11000) {
    const duplicateField = Object.keys(error.keyValue ?? {})[0] ?? 'Value'
    return `${duplicateField} already exists`
  } else {
    // Never return raw driver/ORM/vendor text to the browser. Domain errors
    // ("Not enough stock", "Shipping is not available…") are short and
    // single-line, so keep those actionable; driver/vendor internals are
    // logged and replaced with a generic message.
    const message =
      typeof error?.message === 'string' ? error.message.trim() : ''
    const looksInternal =
      !message ||
      message.length > 180 ||
      /[\r\n]/.test(message) ||
      /(cast to objectid|mongodb|mongo server|mongoerror|e11000|duplicate key|econn|enotfound|socket hang up|stack trace|at\s+\S+\s+\(.*:\d+:\d+\))/i.test(
        message
      )

    if (looksInternal) {
      // Do not log the error object: driver errors and validation payloads can
      // contain customer emails, addresses or query values. The name is enough
      // to correlate the failure without storing PII.
      logger.error(
        'Unhandled action error:',
        error instanceof Error ? error.name : 'Unknown error'
      )
      return 'Something went wrong. Please try again.'
    }

    return message
  }
}
// checkout cart utility fns:
// rename currentDate futureDate
export function calculateFutureDate(days: number) {
  const currentDate = new Date()
  currentDate.setDate(currentDate.getDate() + days)
  return currentDate
}

export function getMonthName(yearMonth: string): string {
  const [year, month] = yearMonth.split('-').map(Number)
  const date = new Date(year, month - 1)
  const monthName = date.toLocaleString('default', { month: 'long' })
  const now = new Date()

  if (year === now.getFullYear() && month === now.getMonth() + 1) {
    return `${monthName} (ongoing)`
  }
  return monthName
}
// rename currentDate pastDate
export function calculatePastDate(days: number) {
  const currentDate = new Date()
  currentDate.setDate(currentDate.getDate() - days)
  return currentDate
}

export function timeUntilMidnight(): { hours: number; minutes: number } {
  const now = new Date()
  const midnight = new Date()
  midnight.setHours(24, 0, 0, 0) // Set to 12:00 AM (next day)

  const diff = midnight.getTime() - now.getTime() // Difference in milliseconds
  const hours = Math.floor(diff / (1000 * 60 * 60))
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))

  return { hours, minutes }
}

export const formatDateTime = (dateString: Date) => {
  const dateTimeOptions: Intl.DateTimeFormatOptions = {
    month: 'short', // abbreviated month name (e.g., 'Oct')
    year: 'numeric', // abbreviated month name (e.g., 'Oct')
    day: 'numeric', // numeric day of the month (e.g., '25')
    hour: 'numeric', // numeric hour (e.g., '8')
    minute: 'numeric', // numeric minute (e.g., '30')
    hour12: true, // use 12-hour clock (true) or 24-hour clock (false)
  }
  const dateOptions: Intl.DateTimeFormatOptions = {
    // weekday: 'short', // abbreviated weekday name (e.g., 'Mon')
    month: 'short', // abbreviated month name (e.g., 'Oct')
    year: 'numeric', // numeric year (e.g., '2023')
    day: 'numeric', // numeric day of the month (e.g., '25')
  }
  const timeOptions: Intl.DateTimeFormatOptions = {
    hour: 'numeric', // numeric hour (e.g., '8')
    minute: 'numeric', // numeric minute (e.g., '30')
    hour12: true, // use 12-hour clock (true) or 24-hour clock (false)
  }
  const formattedDateTime: string = new Date(dateString).toLocaleString('en-US', dateTimeOptions )
  const formattedDate: string = new Date(dateString).toLocaleString( 'en-US', dateOptions )
  const formattedTime: string = new Date(dateString).toLocaleString('en-US', timeOptions )

  return {
    dateTime: formattedDateTime,
    dateOnly: formattedDate,
    timeOnly: formattedTime,
  }
}
// return the last 6 digits of the id and add .. before it = ..45sd5s
export function formatId(id: string) {
  return `..${id.substring(id.length - 6)}`
}


export function buildUrlQuery({
  basePath,
  params,
  key,
  value,
}: {
  basePath: string
  params: string
  key: string
  value: string | null
}) {
  const currentUrl = qs.parse(params)

  currentUrl[key] = value

  return qs.stringifyUrl(
    {
      url: basePath,
      query: currentUrl,
    },
    { skipNull: true }
  )
}

export function formUrlQuery({
  params,
  key,
  value,
  basePath,
}: {
  params: string
  key: string
  value: string | null
  basePath?: string
}) {
  return buildUrlQuery({
    basePath: basePath ?? window.location.pathname,
    params,
    key,
    value,
  })
}

export const getFilterUrl = ({
  params,
  category,
  tag,
  sort,
  price,
  rating,
  page,
}: {
  params: {
    q?: string  // query:term typed into a search bar.
    category?: string
    tag?: string
    sort?: string
    price?: string
    rating?: string
    page?: string
  }
  category?: string
  tag?: string
  sort?: string
  price?: string
  rating?: string
  page?: string
}) => {
  const newParams = { ...params }
  // Changing a filter or sort starts a new result set; keeping the old page
  // number shows an empty grid (e.g. page 2 of a 1-page category).
  if (category || tag || sort || price || rating) delete newParams.page
  if (category) newParams.category = category
  if (tag) newParams.tag = slugify(tag)
  if (sort) newParams.sort = sort
  if (price) newParams.price = price
  if (rating) newParams.rating = rating
  if (page) newParams.page = page
  return `/search?${new URLSearchParams(newParams).toString()}`
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Only allow same-origin relative paths as post-auth redirect targets.
 * `redirect()` accepts absolute URLs, so an unchecked `callbackUrl` is an
 * open redirect. Reject protocol-relative (`//evil.com`), absolute, and
 * backslash-tricks (`/\evil.com`) values.
 */
export function safeCallbackUrl(callbackUrl?: string | null): string {
  if (!callbackUrl) return '/'
  if (!callbackUrl.startsWith('/')) return '/'
  if (callbackUrl.startsWith('//')) return '/'
  if (callbackUrl.includes('\\')) return '/'
  return callbackUrl
}

export function generateVerificationToken() {
  const token = crypto.randomBytes(32).toString('hex') // raw token to email
  const hashedToken = crypto.createHash('sha256').update(token).digest('hex') // store in DB
  return { token, hashedToken }
}


// GENERATE A 6-DIGIT OTP THAT IS NOT SEQUENTIAL OR REPEATED
export async function generateOtp(): Promise<OtpResult> {
  // TypeScript helper functions with proper typing
  function isSequential(current: string, previous: string | null): boolean {
    if (previous === null) return false;
    return Math.abs(parseInt(current) - parseInt(previous)) === 1;
  }

  function isRepeated(current: string, previous: string | null): boolean {
    if (previous === null) return false;
    return current === previous;
  }

  let otp = '';
  let previousDigit: string | null = null;
  
  // Generate 6-digit OTP with constraints
  for (let i = 0; i < 6; i++) {
    let digit: string;
    let attempts = 0;
    
    do {
      // crypto.randomInt is a CSPRNG; Math.random is predictable and must not
      // be used for a credential that unlocks checkout/account access.
      digit = crypto.randomInt(0, 10).toString();
      attempts++;
    } while (
      (isSequential(digit, previousDigit) || isRepeated(digit, previousDigit)) &&
      attempts < 100
    );
    
    otp += digit; //add digit to string
    previousDigit = digit;
  }
  
  const hashedOtp = crypto.createHash("sha256").update(otp).digest("hex");

  return { otp, hashedOtp };
}

export function formatSeconds(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  
  return minutes > 0 ? `${minutes}m ${remainingSeconds}s` : `${remainingSeconds}s`;
}

export function dateParam(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function parseDateParam(
  dateParam: string | undefined,
  endOfDay: boolean
): Date | undefined {
  if (!dateParam || !/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) return undefined
  // Standardize on UTC: Mongo aggregations bucket with UTC by default, and the
  // VAT report already parses its filters as UTC. Local-midnight boundaries
  // shifted a few hours of orders into the wrong day/month.
  const d = endOfDay
    ? new Date(`${dateParam}T23:59:59.999Z`)
    : new Date(`${dateParam}T00:00:00.000Z`)
  return isNaN(d.getTime()) ? undefined : d
}

export const showLocaleRe = new RegExp(
  `^/(${i18n.locales.map((loc) => loc.code).join('|')})(?=/|$)`
)