import { connectToDatabase } from './db'
import Product from './db/models/product.model'
import type { ICarousel } from '@/types'
import { publicProductFilter } from './product-expiry'

function productSlug(url: string) {
  return url.match(/^\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?product\/([^/?#]+)/)?.[1]
}

export async function getHomeCatalog(carousels: ICarousel[]) {
  await connectToDatabase()
  const slugs = carousels
    .map(({ url }) => productSlug(url))
    .filter((slug): slug is string => !!slug)
  const [available, categories] = await Promise.all([
    slugs.length
      ? Product.distinct('slug', { ...publicProductFilter(), slug: { $in: slugs } })
      : [],
    Product.aggregate<{ name: string; image: string }>([
      { $match: { ...publicProductFilter(), 'images.0': { $exists: true } } },
      { $sort: { countInStock: -1, slug: 1 } },
      { $group: { _id: '$category', image: { $first: { $arrayElemAt: ['$images', 0] } } } },
      { $sort: { _id: 1 } },
      { $limit: 4 },
      { $project: { _id: 0, name: '$_id', image: 1 } },
    ]),
  ])
  const published = new Set<string>(available)
  return {
    slides: carousels.filter(({ url }) => {
      const slug = productSlug(url)
      return !slug || published.has(slug)
    }),
    categories,
  }
}
