import type { IProductInput } from '@/types'

// Existing inventory belongs to the order and inventory ledgers. Match by
// stable variant ID so a reordered catalogue cannot transfer stock across SKUs.
export function catalogueUpdate(
  source: IProductInput,
  current: Pick<IProductInput, 'variants'>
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
  const incoming = new Map(source.variants?.map((v) => [v.id, v]))
  const variants = current.variants ?? []
  if (
    variants.length &&
    (variants.length !== incoming.size ||
      variants.some((v) => incoming.get(v.id)?.sku !== v.sku))
  ) {
    throw new Error(`Variant migration required for ${source.slug}`)
  }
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
  }
  return fields
}
