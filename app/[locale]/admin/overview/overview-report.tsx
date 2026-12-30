'use client'
import { BadgeDollarSign, Barcode, CreditCard, Users } from 'lucide-react'
import Link from 'next/link'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { calculatePastDate, dateParam, formatDateTime, formatNumber, parseDateParam } from '@/lib/utils'
import SalesCategoryPieChart from './sales-category-pie-chart'
import React, { useEffect, useState, useTransition } from 'react'
import { DateRange } from 'react-day-picker'
import { getOrderSummary } from '@/lib/actions/order.actions'
import SalesAreaChart from './sales-area-chart'
import { CalendarDateRangePicker } from './date-range-picker'
import { IOrderList } from '@/types'
import ProductPrice from '@/components/shared/product/product-price'
import TableChart from './table-chart'
import { Skeleton } from '@/components/ui/skeleton'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import {  DATE_RANGE_KEY } from '@/lib/constants'


function storedDateRange(): DateRange | undefined {
  try {
    const raw = window.localStorage.getItem(DATE_RANGE_KEY)
    if (!raw) return undefined
    const { from, to } = JSON.parse(raw)
    const f = parseDateParam(from, false)
    const t = parseDateParam(to, true)
    if (f && t && f.getTime() <= t.getTime()) return { from: f, to: t }
  } catch {
    return undefined
  }
  return undefined
}

export default function OverviewReport({
  fromParam,
  toParam,
}: {
  fromParam?: string
  toParam?: string
}) {
  const t = useTranslations()
  const router = useRouter()

  useEffect(() => {
    if (fromParam || toParam) return          // URL already wins; don't override
    const stored = storedDateRange()
    if (stored) setDate(stored)    
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [date, setDate] = useState<DateRange | undefined>(() => {
    const f = parseDateParam(fromParam, false)
    const tEnd = parseDateParam(toParam, true)
    if (f && tEnd && f.getTime() <= tEnd.getTime()) return { from: f, to: tEnd }
    return { from: calculatePastDate(30), to: new Date() }
  })

  const handleSetDate: React.Dispatch<
    React.SetStateAction<DateRange | undefined>
  > = (value) => {
    setDate(value)
    const next = typeof value === 'function' ? undefined : value
    if (next?.from && next?.to) {
      const from = dateParam(next.from)
      const to = dateParam(next.to)
      window.localStorage.setItem(
        DATE_RANGE_KEY,
        JSON.stringify({ from, to })
      )
      router.replace(`/admin/overview?from=${from}&to=${to}`, {
        scroll: false,
      })
    }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [data, setData] = useState<{ [key: string]: any }>()
 
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    if (date) {
      startTransition(async () => {
        setData(await getOrderSummary(date))
      })
    }
  }, [date])

  if (!data || isPending )
    return (
      <div className='space-y-4'>
        <div>
          <h1 className='h1-bold'>{t('Dashboard')}</h1>
        </div>
        {/* First Row */}
        <div className='flex gap-4'>
          {[...Array(4)].map((_, index) => (
            <Skeleton key={index} className='h-36 w-full' />
          ))}
        </div>

        {/* Second Row */}
        <div>
          <Skeleton className='h-[30rem] w-full' />
        </div>

        {/* Third Row */}
        <div className='flex gap-4'>
          {[...Array(2)].map((_, index) => (
            <Skeleton key={index} className='h-60 w-full' />
          ))}
        </div>

        {/* Fourth Row */}
        <div className='flex gap-4'>
          {[...Array(2)].map((_, index) => (
            <Skeleton key={index} className='h-60 w-full' />
          ))}
        </div>
      </div>
    )

  return (
    <div>
      <div className='flex items-center justify-between mb-2'>
        <h1 className='h1-bold'>{t('Dashboard')}</h1>
        <CalendarDateRangePicker defaultDate={date} setDate={handleSetDate} />
      </div>
      <div className='space-y-4'>
        <div className='grid gap-4  grid-cols-2 lg:grid-cols-4'>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>
                {t('Total Revenue')}
              </CardTitle>
              <BadgeDollarSign />
            </CardHeader>
            <CardContent className='space-y-2'>
              <div className='text-2xl font-bold'>
                <ProductPrice price={data.totalSales} plain />
              </div>
              <div>
                <Link className='text-xs' href='/admin/orders'>
                  {t('View revenue')}
                </Link>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>{t('Sales')}</CardTitle>
              <CreditCard />
            </CardHeader>
            <CardContent className='space-y-2'>
              <div className='text-2xl font-bold'>
                {formatNumber(data.ordersCount)}
              </div>
              <div>
                <Link className='text-xs' href='/admin/orders'>
                  {t('View orders')}
                </Link>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>{t('Customers')}</CardTitle>
              <Users />
            </CardHeader>
            <CardContent className='space-y-2'>
              <div className='text-2xl font-bold'>{data.usersCount}</div>
              <div>
                <Link className='text-xs' href='/admin/users'>
                  {t('View customers')}
                </Link>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
              <CardTitle className='text-sm font-medium'>{t('Products')}</CardTitle>
              <Barcode />
            </CardHeader>
            <CardContent className='space-y-2'>
              <div className='text-2xl font-bold'>{data.productsCount}</div>
              <div>
                <Link className='text-xs' href='/admin/products'>
                  {t('products')}
                </Link>
              </div>
              {(data.lowStockCount ?? 0) > 0 && (
                <div>
                  <Link
                    className='text-destructive text-xs font-medium'
                    href='/admin/inventory'
                  >
                    {t('Low stock alerts')}: {data.lowStockCount}
                  </Link>
                </div>
              )}
              {((data.expiryAlertCounts?.expired ?? 0) > 0 ||
                (data.expiryAlertCounts?.expiringSoon ?? 0) > 0) && (
                <div>
                  <Link
                    className='text-destructive text-xs font-medium'
                    href='/admin/inventory'
                  >
                    {t('Expiry alerts')}: {data.expiryAlertCounts.expired}{' '}
                    {t('Expired')} · {data.expiryAlertCounts.expiringSoon}{' '}
                    {t('Expiring soon')}
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
        <div>
          <Card>
            <CardHeader>
              <CardTitle>{t('Sales Overview')}</CardTitle>
            </CardHeader>
            <CardContent>
              <SalesAreaChart data={data.salesChartData} />
            </CardContent>
          </Card>
        </div>

        <div className='grid gap-4 md:grid-cols-2'>
          <Card>
            <CardHeader>
              <CardTitle>{t('How much you are earning')}</CardTitle>
              <CardDescription>{t('Estimated')} · {t('Last 6 months')}</CardDescription>
            </CardHeader>
            <CardContent>
              <TableChart data={data.monthlySales} labelType='month' />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('Product Performance')}</CardTitle>
              <CardDescription>
                {formatDateTime(date!.from!).dateOnly} {t('to')}{' '}
                {formatDateTime(date!.to!).dateOnly}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TableChart data={data.topSalesProducts} labelType='product' />
            </CardContent>
          </Card>
        </div>

        <div className='grid gap-4 md:grid-cols-2'>
          <Card>
            <CardHeader>
              <CardTitle>{t('Best-Selling Categories')}</CardTitle>
            </CardHeader>
            <CardContent>
              <SalesCategoryPieChart data={data.topSalesCategories} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t('Recent Sales')}</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('Buyer')}</TableHead>
                    <TableHead>{t('Date')}</TableHead>
                    <TableHead>{t('Total')}</TableHead>
                    <TableHead>{t('Actions')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.latestOrders.map((order: IOrderList) => (
                    <TableRow key={order._id}>
                      <TableCell>
                        {order.user ? order.user.name : t('Deleted User')}
                      </TableCell>

                      <TableCell>
                        {formatDateTime(order.createdAt).dateOnly}
                      </TableCell>
                      <TableCell>
                        <ProductPrice price={order.totalPrice} plain />
                      </TableCell>

                      <TableCell>
                        <Link href={`/admin/orders/${order._id}`}>
                          <span className='px-2'>{t('Details')}</span>
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
