import { cwd } from 'process'
import { loadEnvConfig } from '@next/env'
import mongoose from 'mongoose'

import productionData, {
  validateProductionData,
} from '../lib/real-production-data'
import { assertMongoDatabaseName } from '../lib/mongo-uri'
import { normalizeProductVariants } from '../lib/product-variants'
import { syncCatalogue } from '../lib/inventory/sync-catalogue'
import { ProductInputSchema } from '../lib/validator'
import Product from '../lib/db/models/product.model'

loadEnvConfig(cwd())

/**
 * Sync the production catalogue into an existing database without deleting
 * orders, users, invoices or other collections. Existing stock is preserved.
 * Pass --unpublish-missing to hide extra products. Preview with --dry-run.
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
  const unpublish = process.argv.includes('--unpublish-missing')
  const products = productionData.products.map((product) =>
    ProductInputSchema.parse(
      normalizeProductVariants(ProductInputSchema.parse(product))
    )
  )
  for (const product of products) await new Product(product).validate()

  await mongoose.connect(uri)
  try {
    const summary = await syncCatalogue(products, dryRun, unpublish)
    console.log(summary)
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
