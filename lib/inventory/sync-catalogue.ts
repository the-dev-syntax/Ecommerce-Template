import mongoose from 'mongoose'
import Product from '../db/models/product.model'
import type { IProductInput } from '@/types'
import { catalogueUpdate } from './catalogue-sync'

export function syncCatalogue(
  products: IProductInput[],
  dryRun: boolean,
  unpublish: boolean
) {
  if (!products.length) throw new Error('Cannot sync an empty catalogue')
  const catalogueSlugs = products.map((product) => product.slug)
  return mongoose.connection.transaction(async (session) => {
    const existing = await Product.find({ slug: { $in: catalogueSlugs } })
      .select('slug variants')
      .session(session)
      .lean()
    const bySlug = new Map(existing.map((product) => [product.slug, product]))
    const operations = products.map((product) => {
      const current = bySlug.get(product.slug)
      if (!current) return { insertOne: { document: product } }
      return {
        updateOne: {
          filter: { _id: current._id },
          update: { $set: catalogueUpdate(product, current) },
        },
      }
    })
    const missing = { slug: { $nin: catalogueSlugs }, isPublished: true }
    const extras = await Product.find(missing)
      .select('slug')
      .session(session)
      .lean()
    if (!dryRun) {
      await Product.bulkWrite(operations, { session, ordered: true })
      if (unpublish) {
        await Product.updateMany(
          missing,
          { $set: { isPublished: false } },
          { session }
        )
      }
    }
    return {
      dryRun,
      insert: products.length - existing.length,
      update: existing.length,
      unpublish: unpublish ? extras.map((product) => product.slug) : [],
      preservedExtras: unpublish ? 0 : extras.length,
    }
  })
}
