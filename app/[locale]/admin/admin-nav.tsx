'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import React from 'react'

import { cn } from '@/lib/utils'
import { useTranslations } from 'next-intl'

const links = [
  {
    title: 'Setup',
    href: '/admin/setup',
  },
  {
    title: 'Overview',
    href: '/admin/overview',
  },
  {
    title: 'Products',
    href: '/admin/products',
  },
  {
    title: 'Inventory',
    href: '/admin/inventory',
  },
  {
    title: 'Reviews',
    href: '/admin/reviews',
  },
  {
    title: 'Orders',
    href: '/admin/orders',
  },
  {
    title: 'Payments',
    href: '/admin/payments',
  },
  {
    title: 'Shipping',
    href: '/admin/shipping',
  },
  {
    title: 'VAT Report',
    href: '/admin/reports/vat',
  },
  {
    title: 'Users',
    href: '/admin/users',
  },
  {
    title: 'Pages',
    href: '/admin/web-pages',
  },
  {
    title: 'Carousel',
    href: '/admin/settings#setting-carousels',
  },
  {
    title: 'Settings',
    href: '/admin/settings',
  },
  {
    title: 'Audit Log',
    href: '/admin/audit',
  },
]

export function AdminNav({
  className,
  ...props
}: React.HTMLAttributes<HTMLElement>) {
  const pathname = usePathname()
  const t = useTranslations()

  return (
    <nav
      className={cn(
        'flex items-center flex-wrap overflow-hidden gap-2 md:gap-4',
        className
      )}
      {...props}
    >
      {links.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className={cn(
            'transition-colors hover:text-primary-foreground/80 active:opacity-70',
            pathname.includes(item.href)
              ? 'font-semibold text-primary-foreground'
              : 'text-primary-foreground/70'
          )}
        >
          {t(item.title)}
        </Link>
      ))}
    </nav>
  )
}