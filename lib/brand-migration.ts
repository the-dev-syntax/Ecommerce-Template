import { businessStartingInfo as info } from './business-starting-info'
import { LEGAL_NAME, LEGAL_NAME_AR, STORE_NAME } from './store-identity'
import type { ISettingInput, IWebPageInput } from '@/types'

const LEGACY_PRIMARY_COLOR = '#0ea5e9'
const LEGACY_ACCENT_COLOR = '#159105'

type BrandMode = 'store' | 'legal'

function replaceLegacyBrand(value: string, mode: BrandMode): string {
  const legal = mode === 'legal'
  return value
    .replace(
      /Naqaa Elseha Pharmacy\*\* \(صيدلية نقاء الصحة\)/g,
      `${STORE_NAME}**`
    )
    .replace(
      /Naqaa Elseha Pharmacy\s*\(\s*["“]Naqaa Elseha Pharmacy["”]/gi,
      `${LEGAL_NAME} ("${STORE_NAME}"`
    )
    .replace(
      /Naqaa Elseha (?:Pharmacy|Est\.)/gi,
      legal ? LEGAL_NAME : STORE_NAME
    )
    .replace(
      /صيدلية نقاء الصحة|مؤسسة نقاء الصحة/g,
      legal ? LEGAL_NAME_AR : STORE_NAME
    )
    .replace(/\{\{appName\}\}/g, legal ? LEGAL_NAME : STORE_NAME)
}

/**
 * Explicit legal-page rules for the one-time migration of seeded pages.
 * Runtime rendering never guesses a page's legal status from its slug; the
 * migrated database content is the source of truth.
 */
function migrateSeededPageContent(slug: string, content: string): string {
  const isShipping = slug === 'shipping'
  const isConditions = slug === 'conditions-of-use'
  const isLegal =
    isShipping ||
    isConditions ||
    slug === 'privacy-policy' ||
    slug === 'returns-policy'
  let next = replaceLegacyBrand(content, isLegal ? 'legal' : 'store')

  if (isConditions) {
    next = next.replace(
      `By using the ${LEGAL_NAME} website (`,
      `${LEGAL_NAME} operates ${STORE_NAME}. By using the ${STORE_NAME} website (`
    )
  }

  if (isShipping && !next.includes(LEGAL_NAME)) {
    next = next.replace(
      /^(## Shipping Policy[ \t]*\n)\n*/,
      `$1\n${LEGAL_NAME}\n\n`
    )
  }

  return next
}

function updateString(
  target: Record<string, unknown>,
  key: string,
  transform: (value: string) => string
): boolean {
  const value = target[key]
  if (typeof value !== 'string') return false
  const next = transform(value)
  if (next === value) return false
  target[key] = next
  return true
}

export function migrateLegacySettings(setting: ISettingInput): {
  setting: ISettingInput
  changed: boolean
} {
  const next = structuredClone(setting)
  let changed = false
  const transformStore = (value: string) =>
    replaceLegacyBrand(value, 'store')
  const transformLegal = (value: string) =>
    replaceLegacyBrand(value, 'legal')

  changed = updateString(next.site as Record<string, unknown>, 'name', transformStore) || changed
  for (const key of ['description', 'copyright', 'author', 'slogan', 'keywords']) {
    changed = updateString(next.site as Record<string, unknown>, key, transformStore) || changed
  }
  for (const key of ['titleTemplate', 'defaultDescription']) {
    changed = updateString(next.seo as Record<string, unknown>, key, transformStore) || changed
  }
  changed = updateString(next.email as Record<string, unknown>, 'senderName', transformStore) || changed

  for (const template of Object.values(next.emailTemplates)) {
    for (const key of ['subject', 'heading', 'intro', 'footer']) {
      changed = updateString(template as Record<string, unknown>, key, transformStore) || changed
    }
  }

  for (const key of ['legalNameEn', 'legalNameAr']) {
    changed = updateString(next.seller as Record<string, unknown>, key, transformLegal) || changed
  }

  if (next.brand.primaryColor.toLowerCase() === LEGACY_PRIMARY_COLOR) {
    next.brand.primaryColor = info.branding.primaryColor
    changed = true
  }
  if (next.brand.accentColor.toLowerCase() === LEGACY_ACCENT_COLOR) {
    next.brand.accentColor = info.branding.accentColor
    changed = true
  }

  return { setting: next, changed }
}

export function migrateLegacyWebPage(page: IWebPageInput): {
  page: IWebPageInput
  changed: boolean
} {
  const next = structuredClone(page)
  const title = replaceLegacyBrand(next.title, 'store')
  const content = migrateSeededPageContent(next.slug, next.content)
  const changed = title !== next.title || content !== next.content
  next.title = title
  next.content = content
  return { page: next, changed }
}
