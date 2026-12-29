import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  normalizeProductVariants,
  storefrontImages,
  storefrontVariant,
} from '../lib/product-variants'
import type { IProductInput } from '../types'

const base = {
  name: 'Variant product',
  slug: 'variant-product',
  category: 'Test',
  images: ['/images/p1.jpg'],
  brand: 'EV',
  description: 'Test',
  isPublished: true,
  price: 115,
  listPrice: 120,
  countInStock: 5,
  tags: [],
  sizes: ['M'],
  colors: ['Black'],
  avgRating: 0,
  numReviews: 0,
  ratingDistribution: [],
  reviews: [],
  numSales: 0,
} as unknown as IProductInput

describe('normalizeProductVariants', () => {
  it('creates a default variant when none exist', () => {
    const product = normalizeProductVariants({ ...base, weight: 0.4 })
    assert.equal(product.variants?.length, 1)
    assert.equal(product.variants?.[0].countInStock, 5)
    assert.equal(product.variants?.[0].price, 115)
    assert.equal(product.variants?.[0].isDefault, true)
    assert.equal(product.variants?.[0].weight, 0.4)
    assert.deepEqual(product.sizes, ['M'])
    assert.deepEqual(product.colors, ['Black'])
  })

  it('aggregates stock and derives sizes/colors from variants', () => {
    const product = normalizeProductVariants({
      ...base,
      countInStock: 0,
      variants: [
        {
          id: 'v1',
          sku: 'SKU-1',
          size: 'S',
          color: 'Red',
          price: 10,
          listPrice: 12,
          countInStock: 3,
          image: '',
          barcode: '',
          weight: 0,
          isDefault: true,
        },
        {
          id: 'v2',
          sku: 'SKU-2',
          size: 'M',
          color: 'Blue',
          price: 11,
          listPrice: 13,
          countInStock: 4,
          image: '',
          barcode: '',
          weight: 0,
          isDefault: false,
        },
      ],
    })

    assert.equal(product.countInStock, 7)
    assert.deepEqual(product.sizes, ['S', 'M'])
    assert.deepEqual(product.colors, ['Red', 'Blue'])
    assert.equal(product.variants?.[0].isDefault, true)
    assert.equal(product.variants?.[1].isDefault, false)
  })
})

describe('storefront product selection', () => {
  const first = normalizeProductVariants(base).variants![0]
  const standard = { ...first, id: 'standard', size: 'S', isDefault: false }
  const preferred = { ...first, id: 'preferred', size: 'L', isDefault: true }
  const sold = { ...preferred, countInStock: 0 }
  it('prefers an available default and falls back to stock', () => {
    assert.equal(storefrontVariant([standard, preferred]), preferred)
    assert.equal(storefrontVariant([sold, standard]), standard)
    assert.equal(
      storefrontVariant([sold, standard], { variant: 'missing' }),
      standard
    )
    assert.equal(storefrontVariant([]), undefined)
  })
  it('respects explicit sold-out choices and legacy size links', () => {
    assert.equal(
      storefrontVariant([standard, sold], { variant: sold.id }),
      sold
    )
    assert.equal(storefrontVariant([standard, sold], { size: 'L' }), sold)
  })
  it('shows the selected image first without repeating it', () => {
    assert.deepEqual(storefrontImages(['one', 'two', 'two'], 'two'), [
      'two',
      'one',
    ])
    assert.deepEqual(storefrontImages(['one'], 'new'), ['new', 'one'])
  })
})
