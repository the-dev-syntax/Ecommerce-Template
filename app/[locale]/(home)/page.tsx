import Image from 'next/image'
import { isCatalogWebp } from '@/lib/catalog-image'
import ritual from '@/public/images/hdh-ritual.webp'
import { ArrowRight } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/routing'
import { getHomeCatalog } from '@/lib/home-catalog'
import { getProductsByTag } from '@/lib/actions/product.actions'
import { getSetting } from '@/lib/actions/setting.actions'
import { buildPageMetadata } from '@/lib/seo'
import { HomeCarousel } from '@/components/shared/home/home-carousel'
import BrowsingHistoryList from '@/components/shared/browsing-history-list'
import ProductCard from '@/components/shared/product/product-card'

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params
  const t = await getTranslations()
  return buildPageMetadata({ locale, path: '/', title: t('Home Page') })
}

export default async function Page() {
  const [t, { slides, categories }, arrivals, featured, best, deals] = await Promise.all([
    getTranslations(),
    getSetting().then(({ carousels }) => getHomeCatalog(carousels)),
    ...(['new-arrival', 'featured', 'best-seller', 'todays-deal'] as const)
      .map(tag => getProductsByTag({ tag, limit: 4 })),
  ])
  const sections = [
    { title: t('New Arrivals'), tag: 'new-arrival', products: arrivals },
    { title: t('Best Sellers'), tag: 'best-seller', products: best },
    { title: t('Featured Products'), tag: 'featured', products: featured },
    { title: t('todaysDeals'), tag: 'todays-deal', products: deals },
  ]
  const seen = new Set<string>()
  return (
    <>
      <section className="store-hero">
        <div className="store-intro">
          <p>{t('Hero Eyebrow')}</p>
          <h1>{t('Hero Heading')}<br /><em>{t('Hero Emphasis')}</em></h1>
          <Link href="/search">{t('Hero CTA')}<ArrowRight size={18} className="rtl:rotate-180" /></Link>
        </div>
        <div className="store-art">
          <Image src={ritual} alt={t('Hero Image Alt')} placeholder="blur" priority unoptimized />
        </div>
      </section>
      <div className="store-collections">
        {categories.length > 0 && (
          <section>
            <div className="store-section-head">
              <h2>{t('Shop By Category')}</h2>
              <Link href="/search">{t('View All')} <ArrowRight size={16} className="rtl:rotate-180" /></Link>
            </div>
            <div className="store-grid">
              {categories.map(({ name, image }) => (
                <Link className="store-category" key={name} href={'/search?category=' + encodeURIComponent(name)}>
                  <Image src={image} alt="" width={180} height={180}
                    priority unoptimized={isCatalogWebp(image)} />
                  <span>{t.has(name) ? t(name) : name}</span>
                </Link>
              ))}
            </div>
          </section>
        )}
        {sections.map(({ title, tag, products }) => {
          const unique = products.filter(product => !seen.has(product.slug))
          unique.forEach(product => seen.add(product.slug))
          if (!unique.length) return null
          return (
            <section key={tag}>
              <div className="store-section-head">
                <h2>{title}</h2>
                <Link href={'/search?tag=' + tag}>{t('View All')} <ArrowRight size={16} className="rtl:rotate-180" /></Link>
              </div>
              <div className="store-grid">
                {unique.map(product => <ProductCard key={product.slug} product={product} />)}
              </div>
            </section>
          )
        })}
        {slides.length > 0 && <HomeCarousel items={slides} />}
        <BrowsingHistoryList />
      </div>
    </>
  )
}
