import mongoose from 'mongoose'

import Setting from '../lib/db/models/setting.model'
import WebPage from '../lib/db/models/web-page.model'
import {
  migrateLegacySettings,
  migrateLegacyWebPage,
} from '../lib/brand-migration'
import { isDryRun } from '../lib/script-dry-run'
import type { ISettingInput, IWebPageInput } from '../types'

/**
 * One-time migration of the previous Naqaa Elseha Pharmacy branding to the
 * HDH Store trading name and Naqaa Elseha Est. legal name.
 *
 * Run with:
 *   npm run migrate:brand -- --dry-run
 *   npm run migrate:brand
 */
async function main() {
  const uri = process.env.MONGODB_URI
  if (!uri) throw new Error('MONGODB_URI is missing')
  const dryRun = isDryRun()

  await mongoose.connect(uri)
  try {
    const settings = await Setting.find()
    let settingsChanged = 0
    for (const setting of settings) {
      const current = JSON.parse(JSON.stringify(setting)) as ISettingInput
      const { setting: migrated, changed } = migrateLegacySettings(current)
      if (!changed) continue
      settingsChanged += 1
      if (!dryRun) {
        const { _id, __v, createdAt, updatedAt, ...update } = migrated as unknown as Record<string, unknown>
        void _id
        void __v
        void createdAt
        void updatedAt
        await Setting.updateOne(
          { _id: setting._id },
          { $set: update }
        )
      }
    }

    const pages = await WebPage.find()
    let pagesChanged = 0
    for (const page of pages) {
      const current = JSON.parse(JSON.stringify(page)) as IWebPageInput & {
        _id?: unknown
        __v?: number
        createdAt?: unknown
        updatedAt?: unknown
      }
      const { page: migrated, changed } = migrateLegacyWebPage(current)
      if (!changed) continue
      pagesChanged += 1
      if (!dryRun) {
        await WebPage.updateOne(
          { _id: page._id },
          {
            $set: {
              title: migrated.title,
              content: migrated.content,
            },
          }
        )
      }
    }

    console.log({
      dryRun,
      settingsScanned: settings.length,
      settingsChanged,
      pagesScanned: pages.length,
      pagesChanged,
      message: dryRun
        ? 'Dry run completed; no database changes were written.'
        : 'Brand migration completed.',
    })
  } finally {
    await mongoose.disconnect()
  }
}

main().catch((error) => {
  console.error(
    'Brand migration failed:',
    error instanceof Error ? error.message : error
  )
  process.exitCode = 1
})
