'use client'
import BrowsingHistoryList from '@/components/shared/browsing-history-list'
import ProductPrice from '@/components/shared/product/product-price'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import useCartStore from '@/hooks/use-cart-store'
import useSettingStore from '@/hooks/use-setting-store'
import useIsMounted from '@/hooks/use-is-mounted'
import { Skeleton } from '@/components/ui/skeleton'
import { useToast } from '@/hooks/use-toast'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import { isCatalogWebp } from '@/lib/catalog-image'
import { Link, useRouter } from '@/i18n/routing'
import React, { useEffect, useRef } from 'react'

export default function CartPage() {

  const { 
    setting: {
       site, 
       common: {freeShippingMinPrice, taxInclusive} 
      } 
  } = useSettingStore()

  const {
    cart: { items, itemsPrice },
    updateItem,
    removeItem,
    refreshCart,
  } = useCartStore()

  const isMounted = useIsMounted()
  const hasRefreshed = useRef(false)

  // Refresh persisted guest/user carts once on mount so prices, stock and
  // shipping match the current database instead of an old localStorage copy.
  useEffect(() => {
    if (!isMounted || hasRefreshed.current) return
    hasRefreshed.current = true
    refreshCart()
  }, [isMounted, refreshCart])

  const t = useTranslations()
  const { toast } = useToast()
  const router = useRouter()

  if (!isMounted) {
    return (
      <Card className='rounded-none'>
        <CardContent className='p-4 space-y-3'>
          <Skeleton className='h-8 w-48' />
          <Skeleton className='h-40 w-full' />
        </CardContent>
      </Card>
    )
  }

  return (
    <div>
      <div className='grid grid-cols-1 md:grid-cols-4  md:gap-4'>
        {items.length === 0 ? (
          <Card className='col-span-4 rounded-none'>
            <CardHeader className='text-3xl  '>
              {t('Your Shopping Cart is empty')}
            </CardHeader>
            <CardContent>
              {t.rich('Continue shopping on', {
                name: site.name,
                home: (chunks) => <Link href='/'>{chunks}</Link>,
              })}
            </CardContent>
          </Card>
        ) : (
          <>
            <div className='col-span-3'>
              <Card className='rounded-none'>
                <CardHeader className='text-3xl pb-0'>
                  {t('Shopping Cart')}
                </CardHeader>
                <CardContent className='p-4'>
                  <div className='hidden md:flex justify-end border-b mb-4'>{t('Price')}</div>

                  {items.map((item) => (
                    <div
                      key={item.clientId}
                      className='grid grid-cols-[minmax(0,28%)_1fr] md:flex md:flex-row justify-between py-4 border-b gap-3'
                    >
                      <Link href={`/product/${item.slug}`}>
                        <div className='relative aspect-square w-full max-w-24 md:max-w-none md:w-40 bg-white'>
                          <Image
                            src={item.image}
                            unoptimized={isCatalogWebp(item.image)}
                            alt={item.name}
                            fill
                            sizes='(max-width: 767px) 96px, 160px'
                            style={{
                              objectFit: 'contain',
                            }}
                          />
                        </div>
                      </Link>

                      <div className='flex-1 min-w-0 space-y-3'>
                        <Link
                          href={`/product/${item.slug}`}
                          className='text-base md:text-lg hover:no-underline'
                        >
                          {item.name}
                        </Link>
                        {item.variantLabel && (
                          <p className='text-sm'>
                            <span className='font-bold'>{t('Variant')}: </span>{' '}
                            {item.variantLabel}
                          </p>
                        )}
                        {!item.variantLabel && item.color && (
                          <p className='text-sm'>{t('Color')}: {item.color}</p>
                        )}
                        {!item.variantLabel && item.size && (
                          <p className='text-sm'>{t('Size')}: {item.size}</p>
                        )}
                        <div>
                          {item.returnPolicy === 'final_sale' && (
                            <p className='text-destructive text-xs'>
                              {t('Final sale items cannot be returned or refunded')}
                            </p>
                          )}
                        </div>
                        <div className='flex flex-wrap gap-2 items-center'>
                          <Select
                            value={item.quantity.toString()}
                            onValueChange={(value) => {
                              updateItem(item, Number(value)).catch(
                                (error) => {
                                  toast({
                                    variant: 'destructive',
                                    description:
                                      error instanceof Error
                                        ? error.message
                                        : t('Unable to update quantity'),
                                  })
                                }
                              )
                            }}
                          >
                            <SelectTrigger className='w-auto'>
                              <SelectValue>
                                {t('Quantity')}: {item.quantity}
                              </SelectValue>
                            </SelectTrigger>
                            <SelectContent position='popper'>
                              {Array.from({
                                length: item.countInStock,
                              }).map((_, i) => (
                                <SelectItem key={i + 1} value={`${i + 1}`}>
                                  {i + 1}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Button
                            variant={'outline'}
                            onClick={() => {
                              removeItem(item).catch((error) => {
                                toast({
                                  variant: 'destructive',
                                  description:
                                    error instanceof Error
                                      ? error.message
                                      : t('Unable to remove this item'),
                                })
                              })
                            }}
                          >
                            {t('Delete')}
                          </Button>
                        </div>
                      </div>
                      <div className='col-span-full'>
                        <p className='text-end'>
                          {item.quantity > 1 && (
                            <>
                              {item.quantity} x{' '}
                              <ProductPrice price={item.price} plain />
                              <br />
                            </>
                          )}

                          <span className='font-bold text-lg'>
                            <ProductPrice
                              price={item.price * item.quantity}
                              plain
                            />
                          </span>
                        </p>
                      </div>
                    </div>
                  ))}

                  <div className='flex justify-end text-lg my-2'>
                    {t('Subtotal')}{' '}(
                    {items.reduce((acc, item) => acc + item.quantity, 0)}{' '}
                    {t('Items')}):{' '}
                    <span className='font-bold ml-1'>
                      <ProductPrice price={itemsPrice} plain />
                    </span>{' '}
                  </div>
                  {taxInclusive && (
                    <p className='text-muted-foreground text-end text-xs'>
                      {t('Prices include VAT')}
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
            <div>
              <Card className='rounded-none'>
                <CardContent className='py-4 space-y-4'>
                  {itemsPrice < freeShippingMinPrice ? (
                    <div className='flex-1'>
                      {t('Add')}{' '}
                      <span className='text-green-700'>
                        <ProductPrice
                          price={freeShippingMinPrice - itemsPrice}
                          plain
                        />
                      </span>{' '}
                      {t('of eligible items to your order to qualify for FREE Shipping')}
                    </div>
                  ) : (
                    <div className='flex-1'>
                      <span className='text-green-700'>
                        {t('Your order qualifies for FREE Shipping')}
                      </span>{' '}
                       {t('Choose this option at checkout')}
                    </div>
                  )}
                  <div className='text-lg'>
                    {t('Subtotal')}{' '}(
                    {items.reduce((acc, item) => acc + item.quantity, 0)}{' '}
                    {t('Items')}):{' '}
                    <span className='font-bold'>
                      <ProductPrice price={itemsPrice} plain />
                    </span>{' '}
                  </div>
                  <Button
                    onClick={() => router.push('/checkout')}
                    className='rounded-full w-full'
                  >
                    {t('Proceed to Checkout')}
                  </Button>
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
      <BrowsingHistoryList className='mt-10' />
    </div>
  )
}
//  {t('')}
