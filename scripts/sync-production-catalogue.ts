import { cwd } from 'process'
import { loadEnvConfig } from '@next/env'
import mongoose from 'mongoose'

import productionData, {
  validateProductionData,
} from '../lib/real-production-data'
import { assertMongoDatabaseName } from '../lib/mongo-uri'
import { normalizeProductVariants } from '../lib/product-variants'
import Product from '../lib/db/models/product.model'

loadEnvConfig(cwd())

/**
 * Sync the production catalogue into an existing database without deleting
 * orders, users, invoices or other collections. Products are upserted by slug;
 * products that are no longer in the catalogue are unpublished (not deleted).
 *
 *   npm run sync:production-catalogue
 *   npm run sync:production-catalogue -- --dry-run
 */
async function main() {
  const problems = validateProductionData(productionData, {
    requireUsers: false,
  })
  if (problems.length > 0) {
    throw new Error(
      `Production catalogue is not ready:\n- ${problems.join('\n- ')}`
    )
  }

  const uri = process.env.MONGODB_URI
  if (!uri) throw new Error('MONGODB_URI is missing')
  assertMongoDatabaseName(uri)

  const dryRun =
    process.argv.includes('--dry-run') || process.env.DRY_RUN === '1'
  const products = productionData.products.map(normalizeProductVariants)
  const catalogueSlugs = products.map((product) => product.slug)

  await mongoose.connect(uri)
  try {
    const existing = await Product.find({
      slug: { $in: catalogueSlugs },
    })
      .select('slug')
      .lean()
    const existingSlugs = new Set(existing.map((product) => product.slug))
    const toInsert = catalogueSlugs.filter((slug) => !existingSlugs.has(slug))
    const toUpdate = catalogueSlugs.filter((slug) => existingSlugs.has(slug))

    const extraProducts = await Product.find({
      slug: { $nin: catalogueSlugs },
    })
      .select('slug name isPublished')
      .lean()

    if (dryRun) {
      console.log(
        `Dry run: ${products.length} catalogue products (${toInsert.length} insert, ${toUpdate.length} update); ${extraProducts.length} extra products would be unpublished.`
      )
      for (const product of extraProducts) {
        console.log(`  extra: ${product.slug} (${product.name})`)
      }
      return
    }

    const operations = products.map((product) => {
      const {
        reviews,
        avgRating,
        numReviews,
        ratingDistribution,
        numSales,
        ...catalogueFields
      } = product
      return {
        updateOne: {
          filter: { slug: product.slug },
          update: {
            $set: catalogueFields,
            $setOnInsert: {
              reviews,
              avgRating,
              numReviews,
              ratingDistribution,
              numSales,
            },
          },
          upsert: true,
        },
      }
    })

    const result = await Product.bulkWrite(operations)

    if (extraProducts.length > 0) {
      await Product.updateMany(
        { slug: { $nin: catalogueSlugs } },
        { $set: { isPublished: false } }
      )
    }

    console.log({
      catalogueProducts: products.length,
      inserted: result.upsertedCount,
      updated: result.modifiedCount,
      matched: result.matchedCount,
      unpublishedExtraProducts: extraProducts.length,
      extraProducts: extraProducts.map((product) => product.slug),
    })
  } finally {
    await mongoose.disconnect()
  }
}

main().catch((error) => {
  console.error(
    'Production catalogue sync failed:',
    error instanceof Error ? error.message : error
  )
  process.exitCode = 1
})
