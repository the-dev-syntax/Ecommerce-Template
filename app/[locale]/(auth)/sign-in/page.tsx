import { Metadata } from 'next'
import { Link } from '@/i18n/routing'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'

import { auth } from '@/auth'
import SeparatorWithOr from '@/components/shared/separator-or'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

import CredentialsSignInForm from './credentials-signin-form'
import { Button } from '@/components/ui/button'
import { getSetting } from '@/lib/actions/setting.actions'
import { GoogleSignInForm } from './google-signin-form'
import { safeCallbackUrl } from '@/lib/utils'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations()
  return {
    title: t('Sign In'),
    robots: { index: false, follow: false },
  }
}

export default async function SignIn(props: { searchParams: Promise<{ callbackUrl: string }> }) {
  
  const searchParams = await props.searchParams
  const t = await getTranslations()

  const { callbackUrl: rawCallbackUrl = '/' } = searchParams
  const callbackUrl = safeCallbackUrl(rawCallbackUrl)

  const session = await auth()
  // if session true , the user is already logged in , just redirect to wherever came from (callbackUrl).
  if (session) {
    return redirect(callbackUrl)
  }

  const { site } = await getSetting()

  return (
    <div className='w-full'>
      <Card>
        <CardHeader>
          <CardTitle className='text-2xl'>{t('Sign In')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div>
            <CredentialsSignInForm />
          </div>
            <SeparatorWithOr />
            <div className='mt-4'>
              <GoogleSignInForm />
            </div>
        </CardContent>
      </Card>
      <SeparatorWithOr>{t('New to {name}?', { name: site.name })}</SeparatorWithOr>
      <Link href={`/sign-up?callbackUrl=${encodeURIComponent(callbackUrl)}`}>
        <Button className='w-full' variant='outline'>
          {t('Create your {name} account', { name: site.name })}
        </Button>
      </Link>
    </div>
  )
}