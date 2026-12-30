import type { IProductInput, IProductVariant } from '@/types'

export type CatalogueUpdateOptions = {
  /**
   * When true, import inventory quantities from the source catalogue as an
   * explicit stock operation. Ordinary catalogue updates leave stock alone.
   */
  importStock?: boolean
}

type CatalogueCurrent = Pick<IProductInput, 'variants'> &
  Partial<Pick<IProductInput, 'countInStock'>>

export type CatalogueStockChange = {
  variantId?: string
  sku?: string
  variantLabel?: string
  previousStock: number
  newStock: number
  quantityChange: number
}

function variantLabel(variant: Pick<IProductVariant, 'size' | 'color'>) {
  return [variant.size, variant.color].filter(Boolean).join(' / ')
}

function assertVariantIdentity(
  source: IProductInput,
  current: CatalogueCurrent
) {
  const incoming = new Map(source.variants?.map((v) => [v.id, v]))
  const variants = current.variants ?? []
  if (
    variants.length &&
    (variants.length !== incoming.size ||
      variants.some((v) => incoming.get(v.id)?.sku !== v.sku))
  ) {
    throw new Error(`Variant migration required for ${source.slug}`)
  }
  return { incoming, variants }
}

function sourceStockTotal(source: IProductInput) {
  const variants = source.variants ?? []
  return variants.length
    ? variants.reduce((total, variant) => total + (variant.countInStock ?? 0), 0)
    : source.countInStock ?? 0
}

// Existing inventory belongs to the order and inventory ledgers. Match by
// stable variant ID so a reordered catalogue cannot transfer stock across SKUs.
export function catalogueUpdate(
  source: IProductInput,
  current: CatalogueCurrent,
  options: CatalogueUpdateOptions = {}
) {
  const {
    name,
    brand,
    category,
    description,
    images,
    tags,
    isPublished,
    price,
    listPrice,
    expiryDate,
    lowStockThreshold,
    weight,
    taxCategory,
    exemptionReasonCode,
    returnPolicy,
    colors,
    sizes,
  } = source
  const { incoming, variants } = assertVariantIdentity(source, current)
  const fields: Record<string, unknown> = {
    name,
    brand,
    category,
    description,
    images,
    tags,
    isPublished,
    price,
    listPrice,
    expiryDate,
    lowStockThreshold,
    weight,
    taxCategory,
    exemptionReasonCode,
    returnPolicy,
    colors,
    sizes,
  }
  for (const [index, variant] of variants.entries()) {
    const next = incoming.get(variant.id)!
    for (const key of [
      'price',
      'listPrice',
      'weight',
      'image',
      'barcode',
      'size',
      'color',
      'isDefault',
    ] as const) {
      fields[`variants.${index}.${key}`] = next[key]
    }
    // Inventory is only touched during an explicit stock import. Variant
    // identifiers are never rewritten by catalogue updates.
    if (options.importStock) {
      fields[`variants.${index}.countInStock`] = next.countInStock
    }
  }
  if (options.importStock) {
    fields.countInStock = sourceStockTotal(source)
  }
  return fields
}

/**
 * Build a new catalogue product document. Ordinary catalogue sync creates new
 * products with zero stock; inventory only comes from an explicit stock import.
 */
export function prepareCatalogueInsert(
  source: IProductInput,
  options: CatalogueUpdateOptions = {}
): IProductInput {
  const variants = source.variants?.map((variant) => ({
    ...variant,
    countInStock: options.importStock ? variant.countInStock : 0,
  }))
  return {
    ...source,
    variants,
    countInStock: options.importStock ? sourceStockTotal(source) : 0,
  }
}

/**
 * Plan the inventory changes for an explicit stock import. Existing variant
 * IDs are matched against the source and the product total always equals the
 * sum of its variants afterward.
 */
export function planCatalogueStockChanges(
  source: IProductInput,
  current?: CatalogueCurrent | null
): CatalogueStockChange[] {
  const incomingVariants = source.variants ?? []
  if (!current) {
    if (incomingVariants.length) {
      return incomingVariants
        .filter((variant) => variant.countInStock !== 0)
        .map((variant) => ({
          variantId: variant.id,
          sku: variant.sku,
          variantLabel: variantLabel(variant),
          previousStock: 0,
          newStock: variant.countInStock,
          quantityChange: variant.countInStock,
        }))
    }
    const newStock = source.countInStock ?? 0
    return newStock === 0
      ? []
      : [
          {
            previousStock: 0,
            newStock,
            quantityChange: newStock,
          },
        ]
  }

  const { incoming, variants } = assertVariantIdentity(source, current)
  if (variants.length) {
    return variants.flatMap((variant) => {
      const next = incoming.get(variant.id)!
      const previousStock = variant.countInStock ?? 0
      const newStock = next.countInStock ?? 0
      if (previousStock === newStock) return []
      return [
        {
          variantId: variant.id,
          sku: variant.sku,
          variantLabel: variantLabel(next),
          previousStock,
          newStock,
          quantityChange: newStock - previousStock,
        },
      ]
    })
  }

  const previousStock = current.countInStock ?? 0
  const newStock = sourceStockTotal(source)
  if (previousStock === newStock) return []
  return [
    {
      previousStock,
      newStock,
      quantityChange: newStock - previousStock,
    },
  ]
}
