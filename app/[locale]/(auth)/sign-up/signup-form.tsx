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
import { IUserSignUp } from '@/types'
import { registerUser, signInWithCredentials } from '@/lib/actions/user.actions'
import { toast } from '@/hooks/use-toast'
import { zodResolver } from '@hookform/resolvers/zod'
import { UserSignUpSchema } from '@/lib/validator'
import { Separator } from '@/components/ui/separator'
import { isRedirectError } from 'next/dist/client/components/redirect-error'
import useSettingStore from '@/hooks/use-setting-store'
import { useLocale, useTranslations } from 'next-intl'
import { localizedPath } from '@/lib/utils'
import { Checkbox } from '@/components/ui/checkbox'
import useIsMounted from '@/hooks/use-is-mounted'


const signUpDefaultValues = {
  name: '',
  email: '',
  password: '',
  confirmPassword: '',
  termsAccepted: false,
}

export default function SignUpForm() {
  const { setting: { site } } = useSettingStore()  
  const tForm = useTranslations()
  const tFooter = useTranslations()
  const locale = useLocale()
  
  const searchParams = useSearchParams()
  const callbackUrl = searchParams.get('callbackUrl') || '/'
  
  const form = useForm<IUserSignUp>({
    resolver: zodResolver(UserSignUpSchema),
    defaultValues: signUpDefaultValues,
  })

  const { control, handleSubmit, formState } = form
  const isMounted = useIsMounted()

  const onSubmit = async (data: IUserSignUp) => {
    try {
      const res = await registerUser(data)
      if (!res.success) {
        toast({
          title: tForm('Error'),
          description: tForm('Unable to create account, please check your details'),
          variant: 'destructive',
        })
        return
      }
      toast({
        title: tForm('Success'),
        description: tForm('Account created successfully, please verify your email'),
        duration: 10000,
      })
      await signInWithCredentials({
        email: data.email,
        password: data.password,
      })  
      
      redirect(localizedPath(locale, '/verify-email'))

    } catch (error) {
      if (isRedirectError(error)) {
        throw error
      }
      toast({
        title: tForm('Error'),
        description: tForm('Invalid email or password'),
        variant: 'destructive',
      })
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={handleSubmit(onSubmit)} inert={!isMounted}>
        <div className='space-y-6'>
          <FormField
            control={control}
            name='name'
            render={({ field }) => (
              <FormItem className='w-full'>
                <FormLabel>{tForm('Name')}</FormLabel>
                <FormControl>
                  <Input placeholder={tForm('Enter Name')} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={control}
            name='email'
            render={({ field }) => (
              <FormItem className='w-full'>
                <FormLabel>{tForm('Email')}</FormLabel>
                <FormControl>
                  <Input placeholder={tForm('Enter email address')} {...field} />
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
                <FormLabel>{tForm('Password')}</FormLabel>
                <FormControl>
                  <Input
                    type='password'
                    placeholder={tForm('Enter password')}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name='confirmPassword'
            render={({ field }) => (
              <FormItem className='w-full'>
                <FormLabel>{tForm('Confirm Password')}</FormLabel>
                <FormControl>
                  <Input
                    type='password'
                    placeholder={tForm('Confirm Password')}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={control}
            name='termsAccepted'
            render={({ field }) => (
              <FormItem className='flex flex-row items-start gap-2 space-y-0'>
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(checked) =>
                      field.onChange(checked === true)
                    }
                  />
                </FormControl>
                <div className='space-y-1 leading-tight'>
                  <FormLabel className='text-sm font-normal'>
                    {tForm('By creating an account, you agree to')}{' '}
                    {site.name}&apos;s{' '}
                    <Link href='/page/conditions-of-use'>
                      {tFooter('Conditions of Use')}
                    </Link>{' '}
                    {tForm('and')}{' '}
                    <Link href='/page/privacy-policy'>
                      {tFooter('Privacy Notice')}
                    </Link>
                  </FormLabel>
                  <FormMessage />
                </div>
              </FormItem>
            )}
          />
          <div>
            <Button
              type={isMounted ? 'submit' : 'button'}
              disabled={!isMounted || formState.isSubmitting}
            >
              {tForm('Sign Up')}
            </Button>
          </div>
          <Separator className='mb-4' />
          <div className='text-sm'>
            {tForm('Already have an account')}?{' '}
            <Link className='link' href={`/sign-in?callbackUrl=${encodeURIComponent(callbackUrl)}`}>
              {tForm('Sign In')}
            </Link>
          </div>
        </div>
      </form>
    </Form>
  )
}