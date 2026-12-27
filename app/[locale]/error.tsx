'use client'
import React, { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslations } from 'next-intl'

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const t = useTranslations()

  useEffect(() => {
    // Log the detail for operators; never render server/internal messages to
    // the customer in production.
    console.error('Page error:', {
      message: error.message,
      digest: error.digest,
    })
  }, [error])

  return (
    <div className='flex flex-col items-center justify-center min-h-screen '>
      <div className='p-6 rounded-lg shadow-md w-full max-w-md text-center'>
        <h1 className='text-3xl font-bold mb-4'>
          {t('Something went wrong')}
        </h1>
        <p className='text-muted-foreground'>
          {t('An unexpected error occurred, please try again')}
        </p>
        <Button variant='outline' className='mt-4' onClick={() => reset()}>
          {t('Try again')}
        </Button>
        <Button
          variant='outline'
          className='mt-4 ml-2'
          onClick={() => (window.location.href = '/')}
        >
          {t('Back To Home')}
        </Button>
      </div>
    </div>
  )
}
