'use client'

import { useRef } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useRouter } from '@/i18n/routing'
import { useTranslations } from 'next-intl'
import { useToast } from '@/hooks/use-toast'
import useIsMounted from '@/hooks/use-is-mounted'

import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { resetPassword } from '@/lib/actions/user.actions'
import { ResetPasswordSchema } from '@/lib/validator'
import { IResetPassword } from '@/types'

export function ResetPasswordForm({ token }: { token: string }) {
  const t = useTranslations()
  const router = useRouter()
  const { toast } = useToast()
  const isMounted = useIsMounted()
  const submittingRef = useRef(false)

  const form = useForm<IResetPassword>({
    resolver: zodResolver(ResetPasswordSchema),
    defaultValues: {
      token,
      newPassword: '',
      confirmPassword: '',
    },
  })

  async function onSubmit(values: IResetPassword) {
    // Guard against rapid double-clicks/Enter before React disables the button.
    if (submittingRef.current) return
    submittingRef.current = true
    try {
      const res = await resetPassword(values)

      if (!res.success) {
        return toast({
          variant: 'destructive',
          description: res.message,
        })
      }

      toast({
        description: res.message,
      })
      router.push('/sign-in')
    } catch {
      toast({
        variant: 'destructive',
        description: t('Something went wrong, please try again'),
      })
    } finally {
      submittingRef.current = false
    }
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        inert={!isMounted}
        className='flex flex-col gap-5'
      >
        <FormField
          control={form.control}
          name='newPassword'
          render={({ field }) => (
            <FormItem className='w-full'>
              <FormLabel className='font-bold'>{t('New Password')}</FormLabel>
              <FormControl>
                <Input
                  type='password'
                  placeholder={t('Enter password')}
                  autoComplete='new-password'
                  {...field}
                  className='input-field'
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name='confirmPassword'
          render={({ field }) => (
            <FormItem className='w-full'>
              <FormLabel className='font-bold'>
                {t('Confirm Password')}
              </FormLabel>
              <FormControl>
                <Input
                  type='password'
                  placeholder={t('Confirm Password')}
                  autoComplete='new-password'
                  {...field}
                  className='input-field'
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <Button
          type={isMounted ? 'submit' : 'button'}
          size='lg'
          disabled={!isMounted || form.formState.isSubmitting}
          className='button w-full'
        >
          {form.formState.isSubmitting
            ? t('Submitting')
            : t('Reset Password')}
        </Button>
      </form>
    </Form>
  )
}
