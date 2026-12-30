'use client'

import { useTranslations } from 'next-intl'
import { ShoppingBag } from 'lucide-react'
import { Link } from '@/i18n/routing'
import useIsMounted from '@/hooks/use-is-mounted'
import { cn } from '@/lib/utils'
import useCartStore from '@/hooks/use-cart-store'
import useCartSidebar from '@/hooks/use-cart-sidebar'

export default function CartButton() {
  const t = useTranslations()
  const isMounted = useIsMounted()

  const { cart: { items } } = useCartStore()

  const cartItemsCount = items.reduce((a, c) => a + c.quantity, 0)

  const isCartSidebarOpen = useCartSidebar()

  return (
    <Link href='/cart' className='size-11 grid place-items-center header-button'>
      <div className='flex items-end text-xs relative'>
        <ShoppingBag className='size-6 stroke-[1.5]' />

        { isMounted && cartItemsCount > 0 && (
          <span
            className={cn(
              `bg-primary px-1 rounded-full text-primary-foreground text-xs absolute -right-2 -top-2 z-10`,
              cartItemsCount >= 10 && 'text-sm px-0 p-[1px]'
            )}
          >
            {cartItemsCount}
          </span>
        )}
        <span className='sr-only'>{t('Cart')}</span>
       
        { isCartSidebarOpen && (
            <div
              className={`absolute top-[20px] right-[-16px] rotate-[-90deg] z-10 w-0 h-0 border-l-[7px] border-r-[7px] border-b-[8px] border-transparent border-b-background`}
            ></div>
          )
        }
      </div>
    </Link>
  )
}

// explaination in readme file