import { getAllCategories, getAllTags } from '@/lib/actions/product.actions'
import { Link } from '@/i18n/routing'
import Menu from './menu'
import Sidebar from './sidebar'
import { getSetting } from '@/lib/actions/setting.actions'
import Search from './search'
import { auth } from '@/auth'
import HeaderMenuLinks from './menu-links'
import { Suspense } from 'react'
import BrandLogo from '@/components/shared/brand-logo'
import { STORE_WORDMARK_SUFFIX } from '@/lib/store-identity'

export default async function Header() {
  const session = await auth()
  const { site, features, navigation } = await getSetting()
  const [categories, tags] = await Promise.all([getAllCategories(), getAllTags()])
  const availableTags = new Set(tags.map(tag => tag.toLowerCase().replaceAll(' ', '-')))

  const visibleMenus = navigation.header.filter((menu) => {
    if (menu.href.includes('browsing-history')) {
      return features.browsingHistory && !!session
    }
    if (menu.href.startsWith('/search?')) {
      const tag = new URLSearchParams(menu.href.slice(8)).get('tag')
      if (tag) return availableTags.has(tag)
    }
    return true
  })

  return (
    <header className='store-header'>
      <div className='store-mast'>
        <div className='flex items-center justify-between gap-4'>
          <div className='flex items-center'>
            <Link
              href='/'
              className='store-wordmark' aria-label={site.name} dir='ltr'
            >
              <BrandLogo aria-hidden='true' />
              <span>{STORE_WORDMARK_SUFFIX}</span>
            </Link>
          </div>
          <div className='hidden lg:block flex-1 max-w-md'>
            <Search />
          </div>
          <Menu />
        </div>
        <div className='lg:hidden block pb-3'>
          <Search />
        </div>
      </div>
      
      <div className='store-nav'>
      <Sidebar categories={categories} />
        <div className='flex items-center gap-3'>
          <Suspense fallback={null}>
            <HeaderMenuLinks menus={visibleMenus} />
          </Suspense>
        </div>
      </div>
    </header>
  )
}
