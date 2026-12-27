import { auth } from '@/auth'
import { Link } from '@/i18n/routing'
import { Card, CardContent } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Button } from '@/components/ui/button'
import { getTranslations } from 'next-intl/server'
import { RevokeSessionsButton } from './revoke-sessions-button'


// page title = 'Login & Security'
export async function generateMetadata() {
  const t = await getTranslations();
  return {
    title: t('LoginSecurity'),
  };
}

export default async function ProfilePage() {
  const session = await auth()
  const t = await getTranslations()
  const tForm = await getTranslations()

  return (
    <div className='mb-24'>
        <div className='flex gap-2 '>
          <Link href='/account'>{t('YourAccount')}</Link>
          <span>›</span>
          <span>{t('LoginSecurity')}</span>
        </div>
        <h1 className='h1-bold py-4'>{t('LoginSecurity')}</h1>
        <Card className='max-w-2xl '>
          <CardContent className='p-4 flex justify-between flex-wrap'>
            <div>
              <h3 className='font-bold'>{tForm('Name')}</h3>
              <p>{session?.user.name}</p>
            </div>
            <div>
              <Link href='/account/manage/name'>
                <Button className='rounded-full w-32' variant='outline'>
                  {t('Edit')}
                </Button>
              </Link>
            </div>
          </CardContent>
          <Separator />
          <CardContent className='p-4 flex justify-between flex-wrap'>
            <div>
              <h3 className='font-bold'>{tForm('Email')}</h3>
              <p>{session?.user.email}</p>              
            </div>
            <div>
              <Link href='/account/manage/email'>
                <Button                  
                  className='rounded-full w-32'
                  variant='outline'
                >
                  {t('Edit')}
                </Button>
              </Link>
            </div>
          </CardContent>
          <Separator />
          <CardContent className='p-4 flex justify-between flex-wrap'>
            <div>
              <h3 className='font-bold'>{tForm('Password')}</h3>
              <p>************</p>               
            </div>
            <div>
              <Link href='/account/manage/password'>
                <Button                  
                  className='rounded-full w-32'
                  variant='outline'
                >
                  {t('Edit')}
                </Button>
              </Link>
            </div>
          </CardContent>
          <Separator />
          <CardContent className='p-4 flex justify-between flex-wrap gap-4'>
            <div>
              <h3 className='font-bold'>{t('TwoFactorAuthentication')}</h3>
              <p className='text-sm text-muted-foreground'>
                {session?.user.twoFactorEnabled
                  ? t('TwoFactorEnabled')
                  : t('TwoFactorSetupDescription')}
              </p>
            </div>
            <div>
              <Link href='/account/manage/security'>
                <Button className='rounded-full w-32' variant='outline'>
                  {t('Manage')}
                </Button>
              </Link>
            </div>
          </CardContent>
          <Separator />
          <CardContent className='p-4 flex justify-between flex-wrap gap-4'>
            <div>
              <h3 className='font-bold'>{t('Privacy and Data')}</h3>
              <p className='text-sm text-muted-foreground'>
                {t('ExportOrDeleteAccount')}
              </p>
            </div>
            <div>
              <Link href='/account/manage/privacy'>
                <Button className='rounded-full w-32' variant='outline'>
                  {t('Manage')}
                </Button>
              </Link>
            </div>
          </CardContent>
          <Separator />
          <CardContent className='p-4 flex justify-between flex-wrap gap-4'>
            <div>
              <h3 className='font-bold'>{t('Sessions')}</h3>
              <p className='text-sm text-muted-foreground'>
                {t('SignOutEverywhereDescription')}
              </p>
            </div>
            <div>
              <RevokeSessionsButton />
            </div>
          </CardContent>
        </Card>
    </div>
  )
}