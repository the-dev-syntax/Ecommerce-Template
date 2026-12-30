import { getLocale } from 'next-intl/server'

import en from '../messages/en-US.json'
import ar from '../messages/ar.json'
import fr from '../messages/fr.json'

const catalogs: Record<string, Record<string, string>> = {
  'en-US': en,
  ar,
  fr,
}

/**
 * Resolve a user-facing server-action message in the request locale.
 * Falls back to the English catalog outside a Next.js request (for example in
 * unit tests) so actions remain safe to call directly.
 */
export async function actionMessage(key: string): Promise<string> {
  const fallback = catalogs['en-US'][key] ?? key
  try {
    const locale = await getLocale()
    return catalogs[locale]?.[key] ?? fallback
  } catch {
    return fallback
  }
}
