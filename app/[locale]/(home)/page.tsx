import { HomeCarousel } from '@/components/shared/home/home-carousel'
import { getHomeCatalog } from '@/lib/home-catalog'
import {
  getProductsByTag,
  getProductsForCard,
} from '@/lib/actions/product.actions'
import { HomeCard } from '@/components/shared/home/home-card'
import ProductSlider from '@/components/shared/product/product-slider'
import { Card, CardContent } from '@/components/ui/card'
import { getSetting } from '@/lib/actions/setting.actions'
import { getTranslations } from 'next-intl/server'
import BrowsingHistoryList from '@/components/shared/browsing-history-list'
import { Metadata } from 'next'
import { buildPageMetadata } from '@/lib/seo'



export async function generateMetadata(props: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await props.params
  const t = await getTranslations();
  return buildPageMetadata({
    locale,
    path: '/',
    title: t('Home Page'),
  })
}

export default async function Page() {

  // Parallelize all data fetching to avoid sequential database calls
  // This prevents timeout issues on Vercel serverless functions
  const [
    t,
    { slides, categories },
    todaysDeals,
    bestSellingProducts,
    newArrivals,
    featureds,
    bestSellers,
  ] = await Promise.all([
    getTranslations(),
    getSetting().then(({ carousels }) => getHomeCatalog(carousels)),
    getProductsByTag({ tag: 'todays-deal' }),
    getProductsByTag({ tag: 'best-seller' }),
    getProductsForCard({ tag: 'new-arrival', limit: 4 }),
    getProductsForCard({ tag: 'featured', limit: 4 }),
    getProductsForCard({ tag: 'best-seller', limit: 4 }),
  ])

  const cards = [
    {
      title: t('Categories to explore'),
      link: {
        text: t('See More'),
        href: '/search',
      },
      items: categories.map(({ name, image }) => ({
        name: t.has(name) ? t(name) : name,
        image,
        href: `/search?category=${encodeURIComponent(name)}`,
      })),
    },
    {
      title: t('Explore New Arrivals'),
      items: newArrivals,
      link: {
        text: t('View All'),
        href: '/search?tag=new-arrival',
      },
    },
    {
      title: t('Discover Best Sellers'),
      items: bestSellers,
      link: {
        text: t('View All'),
        href: '/search?tag=best-seller',
      },
    },
    {
      title: t('Featured Products'),
      items: featureds,
      link: {
        text: t('Shop Now'),
        href: '/search?tag=featured',
      },
    },
  ]

  return (
    <>
      {slides.length > 0 && <HomeCarousel items={slides} />}
      <div className='md:p-4 md:space-y-4 bg-border'>

        <HomeCard cards={cards.filter(card => card.items.length > 0)} />

        {todaysDeals.length > 0 && (
          <Card className='w-full rounded-none'>
            <CardContent className='p-4 items-center gap-3'>
              <ProductSlider title={t('todaysDeals')} products={todaysDeals} />
            </CardContent>
          </Card>
        )}

        {bestSellingProducts.length > 0 && (
          <Card className='w-full rounded-none'>
            <CardContent className='p-4 items-center gap-3'>
              <ProductSlider
                title={t('Best Selling Products')}
                products={bestSellingProducts}
                hideDetails
              />
            </CardContent>
          </Card>
        )}
        
      </div>
      <div className='p-4 bg-background'>
        <BrowsingHistoryList />
      </div>
    </>
  )
}
