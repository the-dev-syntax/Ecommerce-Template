import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Badge } from '@/components/ui/badge'
import { notFound } from 'next/navigation'

import { getProductBySlug, getRelatedProductsByCategory } from '@/lib/actions/product.actions'
import { getSetting } from '@/lib/actions/setting.actions'
import { generateId, localizedPath, round2 } from '@/lib/utils'

import SelectVariant from '@/components/shared/product/select-variant'
import ProductPrice from '@/components/shared/product/product-price'
import ProductGallery from '@/components/shared/product/product-gallery'
import ProductSlider from '@/components/shared/product/product-slider'
import BrowsingHistoryList from '@/components/shared/browsing-history-list'
import AddToBrowsingHistory from '@/components/shared/product/add-to-browsing-history'
import AddToCart from '@/components/shared/product/add-to-cart'

import ReviewList from './review-list'
import { auth } from '@/auth'
import RatingSummary from '@/components/shared/product/rating-summary'
import { getTranslations } from 'next-intl/server'
import { buildPageMetadata } from '@/lib/seo'
import { getSiteUrl } from '@/lib/env'
import { absoluteSiteUrl } from '@/lib/seo-url'
import StructuredData from '@/components/shared/structured-data'

// Force dynamic rendering - this page depends on database queries
export const dynamic = 'force-dynamic'


export async function generateMetadata(props: {
  params: Promise<{ slug: string; locale: string }>
}) {
  const params = await props.params
  const product = await getProductBySlug(params.slug)
  if (!product) notFound()
  return buildPageMetadata({
    locale: params.locale,
    path: `/product/${params.slug}`,
    title: product.name,
    description: product.description,
    images: product.images,
  })
}

export default async function ProductDetails(props: {
  params: Promise<{ slug: string; locale: string }>
  searchParams: Promise<{
    page: string
    color: string
    size: string
    variant: string
  }>
}) {

  const searchParams = await props.searchParams

  const { page, color, size, variant } = searchParams

  const params = await props.params

  const { slug, locale } = params

  const product = await getProductBySlug(slug)
  // Unknown/unpublished slug: render the 404 page instead of throwing a 500.
  if (!product) notFound()
  const variants = product.variants ?? []
  const selectedVariant =
    variants.find((candidate) => candidate.id === variant) ??
    variants.find(
      (candidate) =>
        (!size || candidate.size === size) &&
        (!color || candidate.color === color)
    ) ??
    variants.find((candidate) => candidate.countInStock > 0) ??
    variants[0]
  const selectedStock = selectedVariant?.countInStock ?? product.countInStock
  const selectedPrice = selectedVariant?.price ?? product.price
  const selectedListPrice = selectedVariant?.listPrice ?? product.listPrice
  const selectedImage = selectedVariant?.image || product.images[0]
  const selectedVariantLabel = selectedVariant
    ? [selectedVariant.size, selectedVariant.color].filter(Boolean).join(' / ')
    : undefined

  const relatedProducts = await getRelatedProductsByCategory({
    category: product.category,
    productId: product._id,
    page: Number(page || '1'),
  })

  const session = await auth()

  const t = await getTranslations()
  const returnPolicy = product.returnPolicy ?? 'return_and_refund'
  const { features, availableCurrencies, defaultCurrency, site } =
    await getSetting()
  const baseCurrency =
    availableCurrencies.find((currency) => currency.isBase)?.code ??
    defaultCurrency ??
    'SAR'
  const productUrl = `${getSiteUrl(site.url)}${localizedPath(locale, `/product/${product.slug}`)}`
  const productJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    sku: selectedVariant?.sku || undefined,
    category: product.category,
    brand: { '@type': 'Brand', name: product.brand },
    image: product.images.map((image) => absoluteSiteUrl(getSiteUrl(site.url), image)),
    url: productUrl,
    offers: {
      '@type': 'Offer',
      url: productUrl,
      price: selectedPrice.toFixed(2),
      priceCurrency: baseCurrency.toUpperCase(),
      availability:
        selectedStock > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: {
        '@type': 'Organization',
        name: site.name,
      },
    },
    ...(product.numReviews > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: product.avgRating.toFixed(1),
            reviewCount: product.numReviews,
          },
        }
      : {}),
  }
  
  //used in order: AddToBrowsingHistory, ProductGallery, Rating, Separator, ProductPrice, SelectVariant, Separator, Card, addToCart
  return (
    <div>
      <StructuredData data={productJsonLd} />
      <AddToBrowsingHistory id={product._id} category={product.category} />
      <section>
        <div className='grid grid-cols-1 md:grid-cols-5  '>
          <div className='col-span-2'>
            <ProductGallery images={product.images} />
          </div>

          <div className='flex w-full flex-col gap-2 md:p-5 col-span-2'>
            <div className='flex flex-col gap-3'>
              <p className='p-medium-16 rounded-full bg-grey-500/10   text-grey-500'>
                {t('Brand')}{' '}:{' '}{product.brand} {product.category}
              </p>
              <h1 className='font-bold text-lg lg:text-xl'>{product.name}</h1>
              <div className='flex items-center gap-2'>
                <RatingSummary
                  avgRating={product.avgRating}
                  numReviews={product.numReviews}
                  asPopover
                  ratingDistribution={product.ratingDistribution}
                />
              </div>
              <Separator />
              <div className='flex flex-col gap-3 sm:flex-row sm:items-center'>
                <div className='flex gap-3'>
                  <ProductPrice
                    price={selectedPrice}
                    listPrice={selectedListPrice}
                    isDeal={product.tags.includes('todays-deal')}
                    forListing={false}
                  />
                </div>
              </div>
              <Badge
                variant={
                  returnPolicy === 'final_sale' ? 'destructive' : 'secondary'
                }
                className='w-fit'
              >
                {returnPolicy === 'final_sale'
                  ? t('Final sale')
                  : returnPolicy === 'refund_only'
                    ? t('Refund only')
                    : t('Return and refund')}
              </Badge>
              {returnPolicy === 'final_sale' && (
                <p className='text-destructive text-sm'>
                  {t('Final sale items cannot be returned or refunded')}
                </p>
              )}
            </div>
            <div>
              <SelectVariant
                product={product}
                selectedVariantId={selectedVariant?.id}
              />
            </div>
            <Separator className='my-2' />
            <div className='flex flex-col gap-2'>
              <p className='p-bold-20 text-grey-600'>{t('Description')}:</p>
              <p className='p-medium-16 lg:p-regular-18'>
                {product.description}
              </p>
            </div>
          </div>
          <div>
            <Card>
              <CardContent className='p-4 flex flex-col  gap-4'>
                <ProductPrice price={selectedPrice} />
                {/* 1-if countInStock = a number and it is = 1,2,3 only. 2-if not 0, else out of stock  */}
                {selectedStock > 0 && selectedStock <= 3 && (
                  <div className='text-destructive font-bold'>
                    {t('OnlyOrderSoon', { countInStock: selectedStock })}
                  </div>
                )}
                {selectedStock !== 0 ? (
                  <div className='text-green-700 text-xl'>{t('In Stock')}</div>
                ) : (
                  <div className='text-destructive text-xl'>{t('Out of Stock')}</div>
                )}
                  {selectedStock !== 0 && (
                    <div className='flex justify-center items-center'>
                      <AddToCart
                        item={{
                          clientId: generateId(),
                          product: product._id,
                          countInStock: selectedStock,
                          name: product.name,
                          slug: product.slug,
                          category: product.category,
                          price: round2(selectedPrice),
                          quantity: 1,
                          image: selectedImage,
                          returnPolicy,
                          size: selectedVariant?.size || size || product.sizes[0],
                          color:
                            selectedVariant?.color ||
                            color ||
                            product.colors[0],
                          variantId: selectedVariant?.id,
                          sku: selectedVariant?.sku,
                          variantLabel: selectedVariantLabel,
                          weight: selectedVariant?.weight ?? 0,
                        }}
                      />
                    </div>
                  )}
              </CardContent>
            </Card>

            
          </div>        
        </div>
      </section>

      <section className='mt-10'>
        <h2 className='h2-bold mb-2' id='reviews'>
          {t('Customer Reviews')}
        </h2>
        {features.reviews && (
          <ReviewList product={product} userId={session?.user.id} />
        )}
      </section>

      <section className='mt-10'>
        <ProductSlider
          products={relatedProducts.data}
          title={t('Best Sellers in', { name: product.category })}
        />
      </section>
      <section>
        <BrowsingHistoryList className='mt-10' />
      </section>
    </div>
  )
}

// as this is a dynamic route we need to pass the slug variable to all functions in the page by passing it as props
/* props is an object which have params: which is an object which have slug inside it , 
 and searchParams: which is an object which have page, color and size inside it.
* example:
 props = {slug: 'product-slug', searchParams: {page: '1', color: 'red', size: 'M'}} and all inside props are promises.


 <h1 className='font-bold text-lg lg:text-xl'>{product.name}</h1>
              <div className='flex items-center gap-2'>
                <span>{product.avgRating.toFixed(1)}</span>
                <Rating rating={product.avgRating} />
                <span>{product.numReviews} ratings</span>
              </div>
              <Separator />
*/
