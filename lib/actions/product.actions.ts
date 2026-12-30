'use server'
import { connectToDatabase } from '@/lib/db'
import Product, { IProduct } from '@/lib/db/models/product.model'
import Order from '@/lib/db/models/order.model'
import StockReservation from '@/lib/db/models/stock-reservation.model'
import { clampLimit, clampPage, escapeRegExp, formatError } from '../utils'
import { ProductInputSchema, ProductUpdateSchema } from '../validator'
import { normalizeProductVariants } from '../product-variants'
import { isProductExpired, publicProductFilter } from '../product-expiry'
import { DEFAULT_PRODUCT_SORT, PRODUCT_SORT_QUERY } from '../constants'
import { recordInventoryAdjustment } from '@/lib/inventory/adjustments'
import { IProductInput } from '@/types'
import { z } from 'zod'
import { auth } from '@/auth'
import { getSetting } from './setting.actions'
import { revalidateAllLocales } from '../utils-serverOnly'
import { limitCatalogReadsByIP } from '../rate-limit'
import { logAdminAudit } from '../audit'
import { actionMessage } from '../action-message'

// Categories/tags are read on every header/search render but only change when
// an admin edits a product. Cache them briefly per server instance.
const FACET_CACHE_TTL_MS = 60_000

type FacetCacheEntry<T> = { at: number; value: T }

const globalForProductFacets = global as unknown as {
  categories?: FacetCacheEntry<string[]>
  tags?: FacetCacheEntry<string[]>
}

function clearProductFacetCache() {
  globalForProductFacets.categories = undefined
  globalForProductFacets.tags = undefined
}


//* GET ALL CATEGORIES
export async function getAllCategories() {
  const cached = globalForProductFacets.categories
  if (cached && Date.now() - cached.at < FACET_CACHE_TTL_MS)
    return cached.value

  await connectToDatabase()
  const categories = await Product.find(publicProductFilter()).distinct('category')
  globalForProductFacets.categories = { at: Date.now(), value: categories }
  return categories
}

//* GET PRODUCTS FOR CARD
export async function getProductsForCard({
  tag,
  limit = 4,
}: {
  tag: string
  limit?: number
}) {
  await connectToDatabase()
  const products = await Product.find(
    { tags: { $in: [tag] }, ...publicProductFilter() },
    {
      name: 1,
      href: { $concat: ['/product/', '$slug'] },
      image: { $arrayElemAt: ['$images', 0] },
    }
  )
    .sort({ createdAt: 'desc' })
    .limit(clampLimit(limit, 4))
  return JSON.parse(JSON.stringify(products)) as {
    name: string
    href: string
    image: string
  }[]
}

//* GET PRODUCTS BY TAG
export async function getProductsByTag({
  tag,
  limit = 10,
}: {
  tag: string
  limit?: number
}) {
  await connectToDatabase()
  const products = await Product.find({
    tags: { $in: [tag] },
    ...publicProductFilter(),
  })
    .select('-expiryDate')
    .sort({ createdAt: 'desc' })
    .limit(clampLimit(limit, 10))
  return JSON.parse(JSON.stringify(products)) as IProduct[]
}

// GET ONE PRODUCT BY SLUG
export async function getProductBySlug(slug: string): Promise<IProduct | null> {
  await connectToDatabase()
  const product = await Product.findOne({ slug, ...publicProductFilter() }).select(
    '-expiryDate'
  )
  // Missing/unpublished products are a 404, not a server error.
  if (!product) return null
  return JSON.parse(JSON.stringify(product)) as IProduct
}

//* GET RELATED PRODUCTS WITH SAME CATEGORY
export async function getRelatedProductsByCategory({
  category,
  productId,
  limit = 4, //how many products per page
  page = 1, //current page number
}: {
  category: string
  productId: string
  limit?: number
  page: number
}) {


  await connectToDatabase()
  limit = clampLimit(limit, 4)
  const skipAmount = (clampPage(page) - 1) * limit // explaination down
  const conditions = {
    ...publicProductFilter(),
    category,
    _id: { $ne: productId }, //exclude the current product
  }
  const products = await Product.find(conditions)
    .select('-expiryDate')
    .sort({ numSales: 'desc' })
    .skip(skipAmount)
    .limit(limit)
  const productsCount = await Product.countDocuments(conditions)
  return {
    data: JSON.parse(JSON.stringify(products)) as IProduct[],
    totalPages: Math.ceil(productsCount / limit),
  }
}


// GET ALL PRODUCTS FOR SEARCHES AND QUERIES
export async function getAllProducts({
  query,
  limit,
  page,
  category,
  tag,
  price,
  rating,
  sort,
}: {
  query: string
  category: string
  tag: string
  limit?: number
  page: number
  price?: string
  rating?: string
  sort?: string
}) {
  await limitCatalogReadsByIP()

  const {
    common: { pageSize },
  } = await getSetting()

  limit = clampLimit(limit, pageSize)
  const safePage = clampPage(page)

  await connectToDatabase()

  // Cap every public input: this action is reachable from the unauthenticated
  // search page, so unbounded strings and NaN numbers must not reach Mongo.
  const MAX_TEXT_LENGTH = 100

  const queryText =
    typeof query === 'string' ? query.trim().slice(0, MAX_TEXT_LENGTH) : ''
  const categoryValue =
    typeof category === 'string'
      ? category.trim().slice(0, MAX_TEXT_LENGTH)
      : ''
  const tagValue =
    typeof tag === 'string' ? tag.trim().slice(0, MAX_TEXT_LENGTH) : ''

  const ratingValue = Number(rating)
  const ratingIsValid =
    typeof rating === 'string' &&
    rating !== 'all' &&
    Number.isFinite(ratingValue) &&
    ratingValue >= 0 &&
    ratingValue <= 5

  const priceMatch =
    typeof price === 'string'
      ? price.match(/^(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/)
      : null
  const priceMin = priceMatch ? Number(priceMatch[1]) : NaN
  const priceMax = priceMatch ? Number(priceMatch[2]) : NaN
  const priceIsValid =
    priceMatch !== null &&
    Number.isFinite(priceMin) &&
    Number.isFinite(priceMax) &&
    priceMin <= priceMax

  const queryFilter =
    queryText && queryText !== 'all' // all is the default value given.
      ? {
          name: {
            $regex: escapeRegExp(queryText),
            $options: 'i',
          },
        }
      : {}

  const categoryFilter =
    categoryValue && categoryValue !== 'all' ? { category: categoryValue } : {}

  const tagFilter = tagValue && tagValue !== 'all' ? { tags: tagValue } : {}

  const ratingFilter = ratingIsValid
    ? {
        avgRating: {
          $gte: ratingValue,
        },
      }
    : {}

  const order = PRODUCT_SORT_QUERY[sort ?? ''] ??
    PRODUCT_SORT_QUERY[DEFAULT_PRODUCT_SORT] ?? { _id: -1 as const }
  const filter = {
    ...queryFilter,
    ...tagFilter,
    ...categoryFilter,
    ...ratingFilter,
    ...publicProductFilter(),
  }
  const skip = limit * (safePage - 1)
  let products
  let countProducts
  if (priceIsValid || order.price) {
    // Match storefrontVariant before pagination, even if the default sold out.
    const candidates = (cond: object) => ({
      $filter: { input: { $ifNull: ['$variants', []] }, as: 'v', cond },
    })
    const available = { $gt: ['$$v.countInStock', 0] }
    const preferred = { $eq: ['$$v.isDefault', true] }
    const displayPrice = {
      $let: {
        vars: {
          preferredStock: candidates({ $and: [preferred, available] }),
          stock: candidates(available),
          defaults: candidates(preferred),
        },
        in: {
          $ifNull: [
            { $first: '$$preferredStock.price' },
            { $first: '$$stock.price' },
            { $first: '$$defaults.price' },
            { $first: '$variants.price' },
            '$price',
          ],
        },
      },
    }
    const [result] = await Product.aggregate<{
      rows: IProduct[]
      totals: { count: number }[]
    }>([
      { $match: filter },
      { $set: { displayPrice } },
      ...(priceIsValid
        ? [{ $match: { displayPrice: { $gte: priceMin, $lte: priceMax } } }]
        : []),
      { $sort: { ...(order.price ? { displayPrice: order.price } : order), _id: 1 } },
      { $facet: {
        rows: [{ $skip: skip }, { $limit: limit }, { $unset: ['displayPrice', 'expiryDate'] }],
        totals: [{ $count: 'count' }],
      } },
    ])
    products = result.rows
    countProducts = result.totals[0]?.count ?? 0
  } else {
    products = await Product.find(filter).select('-expiryDate').sort(order)
      .skip(skip).limit(limit).lean()
    countProducts = await Product.countDocuments(filter)
  }

  return {
    products: JSON.parse(JSON.stringify(products)) as IProduct[],
    totalPages: Math.ceil(countProducts / limit),
    totalProducts: countProducts,
    from: limit * (safePage - 1) + 1,
    to: limit * (safePage - 1) + products.length,
  }
}

// GET ALL TAGS
export async function getAllTags() {
  const cached = globalForProductFacets.tags
  if (cached && Date.now() - cached.at < FACET_CACHE_TTL_MS)
    return cached.value

  await connectToDatabase()
  const tags = await Product.aggregate([
    { $match: publicProductFilter() },
    { $unwind: '$tags' },
    { $group: { _id: null, uniqueTags: { $addToSet: '$tags' } } },
    { $project: { _id: 0, uniqueTags: 1 } },
  ])
  
  const value =
    ((tags[0]?.uniqueTags
      .sort((a: string, b: string) => a.localeCompare(b))
      .map((x: string) =>
        x
          .split('-')
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join(' ')
      ) as string[]) || [])

  globalForProductFacets.tags = { at: Date.now(), value }
  return value
}


// DELETE PRODUCT - ADMIN
export async function deleteProduct(id: string) {
  const session = await auth()
      if (session?.user.role !== 'admin' || !session.user.twoFactorEnabled)
        throw new Error('Admin permission required')
  try {
    await connectToDatabase()

    const openOrder = await Order.exists({
      'items.product': id,
      isPaid: { $ne: true },
      isCancelled: { $ne: true },
    })
    if (openOrder)
      throw new Error(
        'Product is part of an open order. Cancel or fulfil the order first.'
      )
    const heldStock = await StockReservation.exists({
      status: 'held',
      'items.product': id,
    })
    if (heldStock)
      throw new Error(
        'Product has stock held by an open order. Release it first.'
      )

    const res = await Product.findByIdAndDelete(id)
    if (!res) throw new Error('Product not found')

    await logAdminAudit({
      actor: session.user,
      action: 'product.delete',
      entityType: 'Product',
      entityId: id,
      before: {
        name: res.name,
        slug: res.slug,
        price: res.price,
        countInStock: res.countInStock,
        isPublished: res.isPublished,
      },
    })
  
    clearProductFacetCache()
    await revalidateAllLocales(`/admin/products`)

    return {
      success: true,
      message: await actionMessage('action_ProductDeleted'),
    }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

// GET ALL PRODUCTS FOR ADMIN
export async function getAllProductsForAdmin({
  query,
  page = 1,
  sort = 'latest',
  limit,
}: {
  query: string
  page?: number
  sort?: string
  limit?: number
}) {
  await connectToDatabase()
  const session = await auth()
      if (session?.user.role !== 'admin' || !session.user.twoFactorEnabled)
        throw new Error('Admin permission required')

  const {
    common: { pageSize },
  } = await getSetting()

  limit = clampLimit(limit, pageSize)
  const safePage = clampPage(page)

  const queryFilter =
    query && query !== 'all'
      ? {
          name: {
            $regex: escapeRegExp(query),
            $options: 'i',
          },
        }
      : {}

  const order: Record<string, 1 | -1> =
    sort === 'best-selling'
      ? { numSales: -1 }
      : sort === 'price-low-to-high'
        ? { price: 1 }
        : sort === 'price-high-to-low'
          ? { price: -1 }
          : sort === 'avg-customer-review'
            ? { avgRating: -1 }
            : { _id: -1 }
  const products = await Product.find({
    ...queryFilter,
  })
    .sort(order)
    .skip(limit * (safePage - 1))
    .limit(limit)
    .lean()

  const countProducts = await Product.countDocuments({
    ...queryFilter,
  })
  return {
    products: JSON.parse(JSON.stringify(products)) as IProduct[],
    totalPages: Math.ceil(countProducts / limit),
    totalProducts: countProducts,
    from: limit * (safePage - 1) + 1,
    to: limit * (safePage - 1) + products.length,
  }
}


// ADMIN ACTIONS FOR PRODUCTS:
// CREATE PRODUCT - ADMIN
export async function createProduct(data: IProductInput) {
  const session = await auth()
  if (session?.user.role !== 'admin' || !session.user.twoFactorEnabled)
    throw new Error('Admin permission required')
  try {    
    await connectToDatabase()

    const product = ProductInputSchema.parse(data)
    if (product.isPublished && isProductExpired(product.expiryDate))
      throw new Error('Cannot publish an expired product')
    const created = await Product.create(normalizeProductVariants(product))

    await logAdminAudit({
      actor: session.user,
      action: 'product.create',
      entityType: 'Product',
      entityId: String(created._id),
      after: {
        name: created.name,
        slug: created.slug,
        price: created.price,
        countInStock: created.countInStock,
        isPublished: created.isPublished,
        expiryDate: created.expiryDate ?? null,
      },
    })
 
    clearProductFacetCache()
    await revalidateAllLocales(`/admin/products`)

    return {
      success: true,
      message: await actionMessage('action_ProductCreated'),
    }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

// UPDATE PRODUCT - ADMIN
export async function updateProduct(data: z.infer<typeof ProductUpdateSchema>) {
  const session = await auth()
  if (session?.user.role !== 'admin' || !session.user.twoFactorEnabled)
    throw new Error('Admin permission required')
  try {
    await connectToDatabase()

    const product = ProductUpdateSchema.parse(data)
    if (product.isPublished && isProductExpired(product.expiryDate))
      throw new Error('Cannot publish an expired product')
    const existing = await Product.findById(product._id)
    if (!existing) throw new Error('Product not found')

    const before = new Map(
      (existing.variants ?? []).map((variant) => [variant.id, variant])
    )
    const normalized = normalizeProductVariants(product)
    const submittedVariants = normalized.variants ?? []
    const update = {
      name: normalized.name,
      slug: normalized.slug,
      category: normalized.category,
      images: normalized.images,
      brand: normalized.brand,
      description: normalized.description,
      price: normalized.price,
      listPrice: normalized.listPrice,
      lowStockThreshold: normalized.lowStockThreshold ?? 5,
      weight: normalized.weight ?? 0,
      expiryDate: normalized.expiryDate ?? null,
      tags: normalized.tags,
      sizes: normalized.sizes,
      colors: normalized.colors,
      isPublished: normalized.isPublished,
      taxCategory: normalized.taxCategory,
      exemptionReasonCode: normalized.exemptionReasonCode,
      returnPolicy: normalized.returnPolicy,
    }

    const submittedIds = new Set(submittedVariants.map((variant) => variant.id))
    const removedVariantIds = [...before.keys()].filter(
      (variantId) => !submittedIds.has(variantId)
    )
    if (removedVariantIds.length > 0) {
      const activeHold = await StockReservation.exists({
        status: 'held',
        'items.product': String(existing._id),
        'items.variantId': { $in: removedVariantIds },
      })
      if (activeHold)
        throw new Error(
          'A variant with an active stock hold cannot be removed. Release or fulfil the order first.'
        )
    }

    // Preserve the live stock of every existing variant inside the database
    // write itself. A stale product form can change metadata, but it can never
    // restore stock that a reservation/return already consumed.
    await Product.updateOne({ _id: product._id }, [
      {
        $set: {
          ...update,
          updatedAt: new Date(),
          variants: {
            $map: {
              input: { $literal: submittedVariants },
              as: 'variant',
              in: {
                $mergeObjects: [
                  '$$variant',
                  {
                    countInStock: {
                      $let: {
                        vars: {
                          current: {
                            $first: {
                              $filter: {
                                input: { $ifNull: ['$variants', []] },
                                as: 'existing',
                                cond: {
                                  $eq: ['$$existing.id', '$$variant.id'],
                                },
                              },
                            },
                          },
                        },
                        in: {
                          $ifNull: [
                            '$$current.countInStock',
                            {
                              $cond: [
                                {
                                  $eq: [
                                    {
                                      $size: {
                                        $ifNull: ['$variants', []],
                                      },
                                    },
                                    0,
                                  ],
                                },
                                '$countInStock',
                                '$$variant.countInStock',
                              ],
                            },
                          ],
                        },
                      },
                    },
                  },
                ],
              },
            },
          },
        },
      },
      {
        $set: {
          countInStock: { $sum: '$variants.countInStock' },
        },
      },
    ])

    const updated = await Product.findById(product._id)
    if (!updated) throw new Error('Product not found after update')
    const after = new Map(
      (updated.variants ?? []).map((variant) => [variant.id, variant])
    )

    for (const [variantId, variant] of after) {
      if (before.has(variantId)) continue
      const previousStock = before.size === 0 ? existing.countInStock : 0
      if (previousStock === variant.countInStock) continue
      await recordInventoryAdjustment({
        product: String(existing._id),
        productName: existing.name,
        variantId,
        sku: variant.sku,
        variantLabel: [variant.size, variant.color].filter(Boolean).join(' / '),
        previousStock,
        newStock: variant.countInStock,
        quantityChange: variant.countInStock - previousStock,
        source: 'product_update',
        reason:
          before.size === 0
            ? 'legacy stock migrated to default variant'
            : 'variant created',
        actorId: session?.user?.id,
        actorEmail: session?.user?.email ?? '',
      })
    }
    for (const [variantId, variant] of before) {
      if (after.has(variantId)) continue
      await recordInventoryAdjustment({
        product: String(existing._id),
        productName: existing.name,
        variantId,
        sku: variant.sku,
        variantLabel: [variant.size, variant.color].filter(Boolean).join(' / '),
        previousStock: variant.countInStock,
        newStock: 0,
        quantityChange: -variant.countInStock,
        source: 'product_update',
        reason: 'variant removed',
        actorId: session?.user?.id,
        actorEmail: session?.user?.email ?? '',
      })
    }

    await logAdminAudit({
      actor: session.user,
      action: 'product.update',
      entityType: 'Product',
      entityId: product._id,
      before: {
        name: existing.name,
        slug: existing.slug,
        price: existing.price,
        listPrice: existing.listPrice,
        isPublished: existing.isPublished,
        countInStock: existing.countInStock,
        expiryDate: existing.expiryDate ?? null,
      },
      after: {
        name: update.name,
        slug: update.slug,
        price: update.price,
        listPrice: update.listPrice,
        isPublished: update.isPublished,
        countInStock: updated.countInStock,
        expiryDate: update.expiryDate,
      },
    })

    clearProductFacetCache()
    await revalidateAllLocales(`/admin/products`)
    await revalidateAllLocales(`/admin/inventory`)

    return {
      success: true,
      message: await actionMessage('action_ProductUpdated'),
    }
  } catch (error) {
    return { success: false, message: formatError(error) }
  }
}

// GET ONE PRODUCT BY ID - ADMIN
export async function getProductById(productId: string) {
  const session = await auth()
  if (session?.user.role !== 'admin' || !session.user.twoFactorEnabled)
    throw new Error('Admin permission required')

  await connectToDatabase()
  const product = await Product.findById(productId)
  return JSON.parse(JSON.stringify(product)) as IProduct
}

// GET ALL SLUGS OF PRODUCTS - PUBLIC
export async function getAllProductSlugs() {
  await connectToDatabase()
    const slugs = await Product.find(publicProductFilter()).select({
      slug: 1,
      _id: 0,
    });

     if (!slugs) throw new Error('Products not found')
 
  return JSON.parse(JSON.stringify(slugs))
}

// GET ALL PRODUCTS FOR SITEMAP- PUBLIC
export async function getAllProductsForSitemap() {
  await connectToDatabase()
  const products = await Product.find(publicProductFilter(), 'slug updatedAt')
    .sort({ updatedAt: -1 })
    .lean()

  if (!products) throw new Error('Products not found')

  return JSON.parse(JSON.stringify(products)) as { slug: string; updatedAt: Date }[]
}
