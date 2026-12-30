import mongoose from 'mongoose'
import Product from '../db/models/product.model'
import type { IProductInput } from '@/types'
import { recordInventoryAdjustment } from './adjustments'
import {
  catalogueUpdate,
  planCatalogueStockChanges,
  prepareCatalogueInsert,
  type CatalogueStockChange,
} from './catalogue-sync'

export type SyncCatalogueOptions = {
  dryRun?: boolean
  unpublishMissing?: boolean
  /**
   * Explicit opt-in stock import. Ordinary catalogue sync only updates product
   * information and preserves all existing inventory quantities.
   */
  importStock?: boolean
}

const STOCK_IMPORT_REASON = 'catalogue_sync'
const STOCK_IMPORT_NOTE = 'Imported from production catalogue'

type ExistingCatalogueProduct = {
  _id: mongoose.Types.ObjectId
  slug: string
  name: string
  countInStock: number
  variants?: IProductInput['variants']
}

function normalizeOptions(
  dryRunOrOptions: boolean | SyncCatalogueOptions,
  unpublish: boolean,
  importStock: boolean
): Required<SyncCatalogueOptions> {
  if (typeof dryRunOrOptions === 'boolean') {
    return {
      dryRun: dryRunOrOptions,
      unpublishMissing: unpublish,
      importStock,
    }
  }
  return {
    dryRun: dryRunOrOptions.dryRun ?? false,
    unpublishMissing: dryRunOrOptions.unpublishMissing ?? false,
    importStock: dryRunOrOptions.importStock ?? false,
  }
}

export function syncCatalogue(
  products: IProductInput[],
  dryRunOrOptions: boolean | SyncCatalogueOptions,
  unpublish = false,
  importStock = false
) {
  if (!products.length) throw new Error('Cannot sync an empty catalogue')
  const options = normalizeOptions(dryRunOrOptions, unpublish, importStock)
  const catalogueSlugs = products.map((product) => product.slug)
  return mongoose.connection.transaction(async (session) => {
    const existing = (await Product.find({ slug: { $in: catalogueSlugs } })
      .select('slug name countInStock variants')
      .session(session)
      .lean()) as unknown as ExistingCatalogueProduct[]
    const bySlug = new Map(existing.map((product) => [product.slug, product]))
    const stockChanges: {
      product: string
      productName: string
      change: CatalogueStockChange
    }[] = []

    const operations = products.map((product) => {
      const current = bySlug.get(product.slug)
      if (!current) {
        const document = prepareCatalogueInsert(product, {
          importStock: options.importStock,
        })
        const _id = new mongoose.Types.ObjectId()
        if (options.importStock) {
          for (const change of planCatalogueStockChanges(product, null)) {
            stockChanges.push({
              product: String(_id),
              productName: product.name,
              change,
            })
          }
        }
        return { insertOne: { document: { ...document, _id } } }
      }

      if (options.importStock) {
        for (const change of planCatalogueStockChanges(product, current)) {
          stockChanges.push({
            product: String(current._id),
            productName: product.name,
            change,
          })
        }
      }
      return {
        updateOne: {
          filter: { _id: current._id },
          update: {
            $set: catalogueUpdate(product, current, {
              importStock: options.importStock,
            }),
          },
        },
      }
    })
    const missing = { slug: { $nin: catalogueSlugs }, isPublished: true }
    const extras = await Product.find(missing)
      .select('slug')
      .session(session)
      .lean()
    if (!options.dryRun) {
      await Product.bulkWrite(operations, { session, ordered: true })
      if (options.unpublishMissing) {
        await Product.updateMany(
          missing,
          { $set: { isPublished: false } },
          { session }
        )
      }
      for (const entry of stockChanges) {
        await recordInventoryAdjustment(
          {
            product: entry.product,
            productName: entry.productName,
            variantId: entry.change.variantId,
            sku: entry.change.sku,
            variantLabel: entry.change.variantLabel,
            previousStock: entry.change.previousStock,
            newStock: entry.change.newStock,
            quantityChange: entry.change.quantityChange,
            source: 'stock_import',
            reason: STOCK_IMPORT_REASON,
            note: STOCK_IMPORT_NOTE,
          },
          { session, strict: true }
        )
      }
    }
    return {
      dryRun: options.dryRun,
      importStock: options.importStock,
      insert: products.length - existing.length,
      update: existing.length,
      unpublish: options.unpublishMissing
        ? extras.map((product) => product.slug)
        : [],
      preservedExtras: options.unpublishMissing ? 0 : extras.length,
      stockAdjustments: stockChanges.length,
    }
  })
}
