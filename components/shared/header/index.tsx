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
    <header className='bg-primary text-primary-foreground'>
      <div className='px-2'>
        <div className='flex items-center justify-between'>
          <div className='flex items-center'>
            <Link
              href='/'
              className='flex items-center header-button font-bold text-2xl m-1'
            >
              <BrandLogo
                label={`${site.name} logo`}
                className='h-9 w-auto sm:h-10'
              />
              {site.name}
            </Link>
          </div>
          <div className='hidden md:block flex-1 max-w-xl'>
            <Search />
          </div>
          <Menu />
        </div>
        <div className='md:hidden block py-2'>
          <Search />
        </div>
      </div>
      
      <div className='flex items-center px-3 mb-[1px] bg-black/20'>
      <Sidebar categories={categories} />
        <div className='flex items-center flex-wrap gap-3 overflow-hidden   max-h-[42px]'>
          <Suspense fallback={null}>
            <HeaderMenuLinks menus={visibleMenus} />
          </Suspense>
        </div>
      </div>
    </header>
  )
}
