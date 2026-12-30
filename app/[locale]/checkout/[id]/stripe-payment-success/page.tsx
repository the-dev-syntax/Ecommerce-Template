'use client'

import { Link } from '@/i18n/routing'
import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import useCartStore from '@/hooks/use-cart-store'
import { CheckCircle, Loader2, RefreshCw, XCircle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { updateOrderToPaidByStripe } from '@/lib/actions/order.actions'

function recoveryMessageKey(outcome: string) {
  if (outcome === 'refunded' || outcome === 'already_refunded')
    return 'Payment was refunded because the order could not be fulfilled'
  if (outcome === 'manual_review')
    return 'Payment was received, but the refund needs manual review, our team will contact you'
  if (outcome === 'in_progress' || outcome === 'retry' || outcome === 'pending')
    return 'Payment was received, the refund is still being processed'
  return 'Payment received'
}

function StripePaymentSuccessContent({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const t = useTranslations()
  const searchParams = useSearchParams()
  const paymentIntent = searchParams.get('payment_intent')
  const redirectStatus = searchParams.get('redirect_status')

  const [orderId, setOrderId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [paymentError, setPaymentError] = useState<string | null>(null)
  const [recovery, setRecovery] = useState<{
    outcome: string
    message: string
  } | null>(null)
  const { clearCart } = useCartStore()

  const isSucceeded = redirectStatus === 'succeeded'

  useEffect(() => {
    params.then((p) => setOrderId(p.id))
  }, [params])

  useEffect(() => {
    if (!orderId || !paymentIntent) return

    if (!isSucceeded) {
      // Payment was cancelled or failed — do NOT clear the cart
      setPaymentError(t('Your payment was not completed, your cart has been kept'))
      setIsLoading(false)
      return
    }

    // Payment succeeded — verify server-side and mark order as paid
    updateOrderToPaidByStripe(orderId, paymentIntent)
      .then((res) => {
        if (res.success) {
          clearCart()
          if ('recovery' in res && res.recovery) {
            setRecovery({ outcome: res.recovery, message: res.message })
          }
        } else {
          setPaymentError(res.message)
        }
      })
      .catch(() => setPaymentError(t('An unexpected error occurred')))
      .finally(() => setIsLoading(false))
  }, [orderId, paymentIntent, isSucceeded, clearCart, t])

  if (isLoading) {
    return (
      <div className="max-w-4xl w-full mx-auto space-y-8">
        <div className="flex flex-col gap-6 items-center py-12">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p>{t('Processing your payment')}</p>
        </div>
      </div>
    )
  }

  if (recovery) {
    const refunded =
      recovery.outcome === 'refunded' ||
      recovery.outcome === 'already_refunded'
    const manual = recovery.outcome === 'manual_review'
    return (
      <div className="max-w-4xl w-full mx-auto space-y-8">
        <div className="flex flex-col gap-6 items-center py-12">
          {refunded ? (
            <CheckCircle className="h-16 w-16 text-green-500" />
          ) : manual ? (
            <XCircle className="h-16 w-16 text-destructive" />
          ) : (
            <RefreshCw className="h-16 w-16 text-primary" />
          )}
          <h1 className="font-bold text-2xl lg:text-3xl">
            {refunded
              ? t('Payment refunded')
              : manual
                ? t('Refund under review')
                : t('Refund in progress')}
          </h1>
          <p className="text-muted-foreground text-center">
            {t(recoveryMessageKey(recovery.outcome))}
          </p>
          <div className="flex gap-4">
            {orderId && (
              <Button asChild>
                <Link href={`/account/orders/${orderId}`}>{t('View Order')}</Link>
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link href="/">{t('Return to Home')}</Link>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (!paymentIntent) {
    return (
      <div className="max-w-4xl w-full mx-auto space-y-8">
        <div className="flex flex-col gap-6 items-center py-12">
          <XCircle className="h-16 w-16 text-destructive" />
          <h1 className="font-bold text-2xl lg:text-3xl">{t('Invalid Payment')}</h1>
          <p>{t('No payment information found')}</p>
          <Button asChild>
            <Link href="/">{t('Return to Home')}</Link>
          </Button>
        </div>
      </div>
    )
  }

  if (paymentError) {
    return (
      <div className="max-w-4xl w-full mx-auto space-y-8">
        <div className="flex flex-col gap-6 items-center py-12">
          <XCircle className="h-16 w-16 text-destructive" />
          <h1 className="font-bold text-2xl lg:text-3xl">{t('Payment Not Completed')}</h1>
          <p className="text-muted-foreground text-center">{paymentError}</p>
          <div className="flex gap-4">
            {orderId && (
              <Button asChild>
                <Link href={`/checkout/${orderId}`}>{t('Try Again')}</Link>
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link href="/">{t('Return to Home')}</Link>
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-4xl w-full mx-auto space-y-8">
      <div className="flex flex-col gap-6 items-center py-12">
        <CheckCircle className="h-16 w-16 text-green-500" />
        <h1 className="font-bold text-2xl lg:text-3xl">
          {t('Thanks for your purchase')}
        </h1>
        <p className="text-muted-foreground text-center">
          {t('We are now processing your order, you will receive a confirmation email shortly')}
        </p>
        <div className="flex gap-4">
          <Button asChild>
            <Link href={`/account/orders/${orderId}`}>{t('View Order')}</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/">{t('Continue Shopping')}</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}

// useSearchParams() suspends during prerendering; without a local boundary the
// whole page bails out of static rendering (build error/warning).
export default function StripePaymentSuccessPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const t = useTranslations()
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl w-full mx-auto space-y-8">
          <div className="flex flex-col gap-6 items-center py-12">
            <Loader2 className="h-12 w-12 animate-spin text-primary" />
            <p>{t('Processing your payment')}</p>
          </div>
        </div>
      }
    >
      <StripePaymentSuccessContent params={params} />
    </Suspense>
  )
}
