'use client'
import { redirect, useSearchParams } from 'next/navigation'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Link } from '@/i18n/routing'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { useForm } from 'react-hook-form'
import { IUserSignIn } from '@/types'
import { signInWithCredentials } from '@/lib/actions/user.actions'

import { toast } from '@/hooks/use-toast'
import { zodResolver } from '@hookform/resolvers/zod'
import { UserSignInSchema } from '@/lib/validator'
import { isRedirectError } from 'next/dist/client/components/redirect-error'
import useSettingStore from '@/hooks/use-setting-store'
import useIsMounted from '@/hooks/use-is-mounted'
import { useTranslations } from 'next-intl'
import { safeCallbackUrl } from '@/lib/utils'
import { Suspense } from 'react'

// Never ship default credentials in the client bundle, even behind a
// development-only branch: the value is still present in the source and can
// leak through a misconfigured build or a copied file.
const signInDefaultValues = {
  email: '',
  password: '',
  totp: '',
}

function VerificationMessage( {isVerified} : {isVerified: boolean} ) {
  const t = useTranslations()

  if (isVerified) {
    return (
      <div className="mb-4 p-3 bg-green-100 text-green-800 border border-green-200 rounded-md">
        ✅ {t('EmailVerifiedSuccess')}
      </div>
    );
  }

  return null; // Don't render anything if the param isn't there
}


export default function CredentialsSignInForm() {
  const searchParams = useSearchParams()
  const callbackUrl = safeCallbackUrl(searchParams.get('callbackUrl'))
  const isVerified = searchParams.get('verified') === 'true';


  const { setting: { site } } = useSettingStore()
  const t = useTranslations()
  const isMounted = useIsMounted()

  const form = useForm<IUserSignIn>({
    resolver: zodResolver(UserSignInSchema),   // zod validation
    defaultValues: signInDefaultValues,
  })

  const { control, handleSubmit, formState } = form

  const onSubmit = async (data: IUserSignIn) => {
    try {
      await signInWithCredentials({   // auth authentication with DB , +token +session
        email: data.email,
        password: data.password,
        totp: data.totp,
      })
      toast({
        title: t('Success'),
        description: t('Signed in successfully'),
        variant: 'default',
      })
      redirect(callbackUrl)
    } catch (error) {
      if (isRedirectError(error)) {
        throw error
      }
      toast({
        title: t('Error'),
        description: t('Invalid email or password'),
        variant: 'destructive',
      })
    }
  }



  return (
    <div>
      <Suspense fallback={null}>
        <VerificationMessage isVerified={isVerified} />
      </Suspense>
      <Form {...form}>
        <form onSubmit={handleSubmit(onSubmit)} inert={!isMounted}>
          <input type='hidden' name='callbackUrl' value={callbackUrl} />
          <div className='space-y-6'>
            <FormField
              control={control}
              name='email'
              render={({ field }) => (
                <FormItem className='w-full'>
                  <FormLabel>{t('Email')}</FormLabel>
                  <FormControl>
                    <Input placeholder={t('Enter email address')} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={control}
              name='password'
              render={({ field }) => (
                <FormItem className='w-full'>
                  <FormLabel>{t('Password')}</FormLabel>
                  <FormControl>
                    <Input
                      type='password'
                      placeholder={t('Enter password')}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={control}
              name='totp'
              render={({ field }) => (
                <FormItem className='w-full'>
                  <FormLabel>{t('AuthenticationCode')}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={t('AuthenticationCodeIfEnabled')}
                      autoComplete='one-time-code'
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div>
              <Button
                type={isMounted ? 'submit' : 'button'}
                disabled={!isMounted || formState.isSubmitting}
              >
                {t('Sign In')}
              </Button>
            </div>
            <div className='text-sm text-end'>
              <Link href='/forgot-password' className='underline'>
                {t('Forgot Password')}
              </Link>
            </div>
            <div className='text-sm'>
              {t('By signing in, you agree to')} {site.name}&apos;s{' '}
              <Link href='/page/conditions-of-use'>{t('Conditions of Use')}</Link>{' '}
              {t('and')}{' '}
              <Link href='/page/privacy-policy'>{t('Privacy Notice')}.</Link>
            </div>
          </div>
        </form>
      </Form>
    </div>
  )
}

/*
? {...field} spreads these values
<Input
  value={field.value}
  onChange={field.onChange}
  onBlur={field.onBlur}
  name={field.name}
  ref={field.ref}
   ... other Input props ...
/>
*/