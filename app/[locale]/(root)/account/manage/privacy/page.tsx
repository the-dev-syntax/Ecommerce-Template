import { getTranslations } from 'next-intl/server'

import { Link } from '@/i18n/routing'
import PrivacyPanel from './privacy-panel'

export async function generateMetadata() {
  const t = await getTranslations()
  return { title: t('Privacy and Data') }
}

export default async function PrivacyPage() {
  const t = await getTranslations()
  return (
    <div className='mb-24'>
      <div className='flex gap-2'>
        <Link href='/account'>{t('YourAccount')}</Link>
        <span>›</span>
        <Link href='/account/manage'>{t('LoginSecurity')}</Link>
        <span>›</span>
        <span>{t('Privacy and Data')}</span>
      </div>
      <h1 className='h1-bold py-4'>{t('Privacy and Data')}</h1>
      <PrivacyPanel />
    </div>
  )
}
