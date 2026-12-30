import { getSetting } from '@/lib/actions/setting.actions'
import BrandLogo from '@/components/shared/brand-logo'
import { Link } from '@/i18n/routing'
import React from 'react'
import { getLocale, getTranslations } from 'next-intl/server'
import { resolveStoreCopyright } from '@/lib/business-starting-info'

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const t = await getTranslations()
  const locale = await getLocale()
  const { site } = await getSetting()

  return (
    <div className='flex flex-col items-center min-h-screen highlight-link  '>
      <header className='mt-8'>
        <Link href='/'>
          <BrandLogo
            label={`${site.name} logo`}
            className='h-16 w-auto text-primary'
          />
        </Link>
      </header>
      <main className='mx-auto max-w-sm min-w-80 p-4'>{children}</main>
      <footer className=' flex-1 mt-8  bg-gray-800 w-full flex flex-col gap-4 items-center p-8 text-sm'>
        <div className='flex justify-center space-x-4'>
          <Link href='/page/conditions-of-use'> {t('Conditions of Use')} </Link>
          <Link href='/page/privacy-policy'> {t('Privacy Notice')} </Link>
          <Link href='/page/contact-us'> {t('Help')} </Link>
        </div>
        <div>
          <p className='text-gray-400'>
            {resolveStoreCopyright(locale, site.copyright)}
          </p>
        </div>
      </footer>
    </div>
  )
}