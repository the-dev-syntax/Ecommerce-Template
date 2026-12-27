import Image from 'next/image'
import Link from 'next/link'
import React from 'react'
import Menu from '@/components/shared/header/menu'
import { AdminNav } from './admin-nav'
import { getSetting } from '@/lib/actions/setting.actions'
import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { getLocale } from 'next-intl/server'
import { localizedPath } from '@/lib/utils'

export const metadata = {
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await auth()
  if (session?.user?.role !== 'admin') redirect('/')
  if (!session.user.twoFactorEnabled) {
    const locale = await getLocale()
    redirect(
      `${localizedPath(locale, '/account/manage/security')}?required=1`
    )
  }

  const { site, brand } = await getSetting()
  return (
    <>
      <div className='flex flex-col'>
        <div className='bg-primary text-primary-foreground'>
          <div className='flex h-16 items-center px-2'>
            <Link href='/' className=' '>
              <Image
                src={brand.logoDark || site.logo}
                width={48}
                height={48}
                alt={`${site.name} logo`}
              />
            </Link>
            <AdminNav className='mx-6 hidden md:flex' />
            <div className='ml-auto flex items-center space-x-4'>
              <Menu forAdmin />
            </div>
          </div>
          <div>
            <AdminNav className='flex md:hidden px-4 pb-2' />
          </div>
        </div>
        <div className='flex-1 p-4'>{children}</div>
      </div>
    </>
  )
}