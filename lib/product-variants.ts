import type { IProductInput, IProductVariant } from '@/types'
import { generateId, round2 } from '@/lib/utils'

function unique(values: string[]) {
  return Array.from(new Set(values.filter(Boolean)))
}

/**
 * Keep the legacy product fields (price, sizes, colors, countInStock) in sync
 * with the variant list. Every product has at least one default variant.
 */
export function normalizeProductVariants(
  product: IProductInput
): IProductInput {
  const variants: IProductVariant[] = (product.variants ?? []).map(
    (variant, index) => ({
      id: variant.id || generateId(),
      sku: variant.sku || `${product.slug}-${index + 1}`,
      size: variant.size ?? '',
      color: variant.color ?? '',
      price: round2(variant.price),
      listPrice: round2(variant.listPrice ?? 0),
      countInStock: Math.max(0, Math.floor(variant.countInStock)),
      image:
        variant.image || product.images?.[index] || product.images?.[0] || '',
      barcode: variant.barcode ?? '',
      // Fall back to the product-level weight so a legacy product without
      // variant weights still pays the correct per-kg shipping surcharge.
      weight: variant.weight ?? product.weight ?? 0,
      isDefault: variant.isDefault,
    })
  )

  if (variants.length === 0) {
    variants.push({
      id: generateId(),
      sku: product.slug,
      size: product.sizes?.[0] ?? '',
      color: product.colors?.[0] ?? '',
      price: round2(product.price),
      listPrice: round2(product.listPrice ?? 0),
      countInStock: Math.max(0, Math.floor(product.countInStock)),
      image: product.images?.[0] ?? '',
      barcode: '',
      weight: product.weight ?? 0,
      isDefault: true,
    })
  }

  const ids = new Set<string>()
  const skus = new Set<string>()
  for (const variant of variants) {
    if (ids.has(variant.id)) {
      throw new Error(`Duplicate variant id: ${variant.id}`)
    }
    if (skus.has(variant.sku)) {
      throw new Error(`Duplicate variant SKU: ${variant.sku}`)
    }
    ids.add(variant.id)
    skus.add(variant.sku)
  }

  let defaultIndex = variants.findIndex((variant) => variant.isDefault)
  if (defaultIndex < 0) defaultIndex = 0
  variants.forEach((variant, index) => {
    variant.isDefault = index === defaultIndex
  })

  return {
    ...product,
    variants,
    sizes: unique(variants.map((variant) => variant.size)),
    colors: unique(variants.map((variant) => variant.color)),
    price: variants[defaultIndex].price,
    listPrice: variants[defaultIndex].listPrice,
    countInStock: variants.reduce(
      (total, variant) => total + variant.countInStock,
      0
    ),
  }
}

// An explicit selection stays visible even when sold out. Otherwise prefer
// a purchasable default and then another available option.
export function storefrontVariant(
  variants: IProductVariant[] = [],
  selection: { variant?: string; size?: string; color?: string } = {}
) {
  const { variant, size, color } = selection
  const chosen = variant && variants.find((v) => v.id === variant)
  if (chosen) return chosen
  const matches = variants.filter(
    (v) => (!size || size === v.size) && (!color || color === v.color)
  )
  const options = matches.length ? matches : variants
  return (
    options.find((v) => v.isDefault && v.countInStock > 0) ??
    options.find((v) => v.countInStock > 0) ??
    options.find((v) => v.isDefault) ??
    options[0]
  )
}

export function storefrontImages(images: string[], selected?: string) {
  return unique([selected || '', ...images])
}
