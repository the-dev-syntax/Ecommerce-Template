import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  catalogueUpdate,
  planCatalogueStockChanges,
  prepareCatalogueInsert,
} from '../lib/inventory/catalogue-sync'
import { naqaaProducts } from '../lib/real-production-data'
import Product from '../lib/db/models/product.model'
import { ProductInputSchema } from '../lib/validator'
import { normalizeProductVariants } from '../lib/product-variants'

function product(slug: string, stock = 5) {
  return normalizeProductVariants(
    ProductInputSchema.parse({
      name: 'Test soap',
      slug,
      category: 'Beauty',
      brand: 'Synthetic',
      description: 'Test soap for catalogue sync tests',
      images: ['/images/test.png'],
      price: 115,
      listPrice: 0,
      countInStock: stock,
      isPublished: true,
      avgRating: 0,
      numReviews: 0,
      numSales: 0,
      ratingDistribution: [1, 2, 3, 4, 5].map((rating) => ({
        rating,
        count: 0,
      })),
      tags: [],
      colors: [],
      sizes: [],
      variants: [
        {
          id: `${slug}-a`,
          sku: `${slug}-a`,
          price: 115,
          listPrice: 0,
          countInStock: stock,
          isDefault: true,
          image: '/images/test.png',
          size: 'A',
          color: '',
          barcode: '',
          weight: 0,
        },
        {
          id: `${slug}-b`,
          sku: `${slug}-b`,
          price: 120,
          listPrice: 0,
          countInStock: 2,
          isDefault: false,
          image: '/images/test.png',
          size: 'B',
          color: '',
          barcode: '',
          weight: 0,
        },
      ],
    })
  )
}

test('catalogue updates preserve live counts and match reordered variants', async () => {
  for (const sourceProduct of naqaaProducts) {
    const source = ProductInputSchema.parse(
      normalizeProductVariants(ProductInputSchema.parse(sourceProduct))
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

test('catalogue stock import is explicit and preserves variant identifiers', () => {
  const current = product('soap', 50)
  const source = {
    ...product('soap', 5),
    name: 'Updated soap',
    variants: product('soap', 5).variants!.map((variant) => ({
      ...variant,
      countInStock: variant.id === 'soap-a' ? 1 : 99,
    })),
  }
  // Put the current variants in a different order from the source to ensure
  // matching uses the stable variant id, not array position.
  const currentRecord = {
    countInStock: 52,
    variants: [...current.variants!].reverse(),
  }

  const ordinary = catalogueUpdate(source, currentRecord)
  assert.equal(ordinary.name, 'Updated soap')
  assert.equal(
    Object.keys(ordinary).some((key) => /countInStock/.test(key)),
    false
  )

  const stockImport = catalogueUpdate(source, currentRecord, {
    importStock: true,
  })
  assert.equal(stockImport['variants.0.countInStock'], 99)
  assert.equal(stockImport['variants.1.countInStock'], 1)
  assert.equal(stockImport.countInStock, 100)
  assert.equal(
    Object.keys(stockImport).some((key) =>
      /\.(id|sku)$|^variants$/.test(key)
    ),
    false
  )

  const changes = planCatalogueStockChanges(source, currentRecord)
  assert.deepEqual(
    changes.map((change) => [
      change.variantId,
      change.sku,
      change.previousStock,
      change.newStock,
      change.quantityChange,
    ]),
    [
      ['soap-b', 'soap-b', 2, 99, 97],
      ['soap-a', 'soap-a', 50, 1, -49],
    ]
  )
})

test('ordinary catalogue inserts start with zero stock unless stock is imported', () => {
  const source = product('new-soap', 12)
  const ordinary = prepareCatalogueInsert(source)
  assert.equal(ordinary.countInStock, 0)
  assert.deepEqual(
    ordinary.variants?.map((variant) => variant.countInStock),
    [0, 0]
  )
  assert.deepEqual(
    ordinary.variants?.map((variant) => variant.id),
    ['new-soap-a', 'new-soap-b']
  )
  assert.equal(source.countInStock, 14)

  const withStock = prepareCatalogueInsert(source, { importStock: true })
  assert.equal(withStock.countInStock, 14)
  assert.deepEqual(
    withStock.variants?.map((variant) => variant.countInStock),
    [12, 2]
  )
  assert.deepEqual(
    planCatalogueStockChanges(source, null).map((change) => [
      change.variantId,
      change.previousStock,
      change.newStock,
    ]),
    [
      ['new-soap-a', 0, 12],
      ['new-soap-b', 0, 2],
    ]
  )
})

test('legacy products without variants keep product-level stock on ordinary sync', () => {
  const source = product('legacy', 12)
  const legacy = { countInStock: 7, variants: [] }
  const ordinary = catalogueUpdate(source, legacy)
  assert.equal('countInStock' in ordinary, false)
  const imported = catalogueUpdate(source, legacy, { importStock: true })
  assert.equal(imported.countInStock, 14)
  assert.deepEqual(planCatalogueStockChanges(source, legacy), [
    {
      previousStock: 7,
      newStock: 14,
      quantityChange: 7,
    },
  ])
})
