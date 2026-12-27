import { getTranslations } from 'next-intl/server'

import { auth } from '@/auth'
import { connectToDatabase } from '@/lib/db'
import User from '@/lib/db/models/user.model'
import { Link } from '@/i18n/routing'
import SecurityPanel from './security-panel'

export async function generateMetadata() {
  const t = await getTranslations()
  return { title: t('Security') }
}

export default async function SecurityPage(props: {
  searchParams: Promise<{ required?: string }>
}) {
  const t = await getTranslations()
  const session = await auth()
  const { required } = await props.searchParams

  let enabled = false
  let remainingRecoveryCodes = 0
  if (session?.user?.id) {
    await connectToDatabase()
    const user = await User.findById(session.user.id).select(
      'twoFactorEnabled +twoFactorRecoveryCodes'
    )
    enabled = Boolean(user?.twoFactorEnabled)
    remainingRecoveryCodes = user?.twoFactorRecoveryCodes?.length ?? 0
  }

  const requiresEnrollment =
    required === '1' || (session?.user?.role === 'admin' && !enabled)

  return (
    <div className='mb-24'>
      <div className='flex gap-2'>
        <Link href='/account'>{t('YourAccount')}</Link>
        <span>›</span>
        <Link href='/account/manage'>{t('LoginSecurity')}</Link>
        <span>›</span>
        <span>{t('Security')}</span>
      </div>
      <h1 className='h1-bold py-4'>{t('Security')}</h1>
      {requiresEnrollment && (
        <div className='mb-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900'>
          {t('TwoFactorAdminRequired')}
        </div>
      )}
      <SecurityPanel
        enabled={enabled}
        remainingRecoveryCodes={remainingRecoveryCodes}
      />
    </div>
  )
}
