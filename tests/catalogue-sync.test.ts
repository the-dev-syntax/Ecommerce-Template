import assert from 'node:assert/strict'
import { test } from 'node:test'
import { catalogueUpdate } from '../lib/inventory/catalogue-sync'
import { naqaaProducts } from '../lib/real-production-data'
import Product from '../lib/db/models/product.model'
import { ProductInputSchema } from '../lib/validator'
import { normalizeProductVariants } from '../lib/product-variants'

test('catalogue updates preserve live counts and match reordered variants', async () => {
  for (const product of naqaaProducts) {
    const source = ProductInputSchema.parse(
      normalizeProductVariants(ProductInputSchema.parse(product))
    )
    await new Product(source).validate()
    const first = source.variants![0]
    const second = {
      ...first,
      id: 'second',
      sku: 'second',
      price: 23,
      isDefault: false,
    }
    const update = catalogueUpdate(
      { ...source, variants: [first, second] },
      { variants: [second, first] }
    )
    assert.equal(update['variants.0.price'], 23)
    assert.equal(
      Object.keys(update).some((key) =>
        /countInStock|numSales|reviews|^variants$/.test(key)
      ),
      false
    )
    assert.throws(
      () => catalogueUpdate(source, { variants: [second] }),
      /migration/
    )
  }
})
