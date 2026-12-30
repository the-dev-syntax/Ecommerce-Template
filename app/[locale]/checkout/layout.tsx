import { HelpCircle } from 'lucide-react'
import BrandLogo from '@/components/shared/brand-logo'
import { Link } from '@/i18n/routing'
import React from 'react'
import { getTranslations } from 'next-intl/server'

export const metadata = {
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

export default async function CheckoutLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const t = await getTranslations()
  return (
    <div className='p-4'>
      <header className='bg-card mb-4 border-b'>
        <div className='max-w-6xl mx-auto flex justify-between items-center'>
          <Link href='/'>
            <BrandLogo
              label={t('Logo')}
              className='h-14 w-auto text-primary'
            />
          </Link>
          <div>
            <h1 className='text-3xl'>{t('Checkout')}</h1>
          </div>
          <div>
            <Link href='/page/contact-us'>
              <HelpCircle className='w-6 h-6' />
            </Link>
          </div>
        </div>
      </header>
      {children}
    </div>
  )
}