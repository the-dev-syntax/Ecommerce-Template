'use client'
import Link from 'next/link'
import DeleteDialog from '@/components/shared/delete-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  deleteProduct,
  getAllProductsForAdmin,
} from '@/lib/actions/product.actions'
import { IProduct } from '@/lib/db/models/product.model'
import React, { useEffect, useRef, useState, useTransition } from 'react'
import { Input } from '@/components/ui/input'
import { formatDateTime, formatId } from '@/lib/utils'
import { getProductExpiryStatus, toDateInputValue } from '@/lib/product-expiry'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslations } from 'next-intl'


type ProductListDataProps = {
  products: IProduct[]
  totalPages: number
  totalProducts: number
  to: number
  from: number
}

function isLowStock(product: IProduct) {
  const threshold = product.lowStockThreshold ?? 5
  return product.variants?.length
    ? product.variants.some((variant) => variant.countInStock <= threshold)
    : product.countInStock <= threshold
}

function ProductExpiryCell({
  expiryDate,
}: {
  expiryDate?: Date | string | null
}) {
  const t = useTranslations()
  const status = getProductExpiryStatus(expiryDate)
  if (status === 'not_applicable') {
    return <span className='text-muted-foreground'>—</span>
  }
  const dateLabel = toDateInputValue(expiryDate)
  if (status === 'valid') {
    return <span className='text-sm'>{dateLabel}</span>
  }
  return (
    <div className='flex flex-col items-start gap-1'>
      <Badge
        variant={status === 'expired' ? 'destructive' : 'outline'}
        className={
          status === 'expiring_soon'
            ? 'border-amber-500 text-amber-600 dark:text-amber-400'
            : undefined
        }
      >
        {status === 'expired' ? t('Expired') : t('Expiring soon')}
      </Badge>
      <span className='text-muted-foreground text-xs'>{dateLabel}</span>
    </div>
  )
}
const ProductList = () => {

  const t = useTranslations()

  const [page, setPage] = useState<number>(1)
  const [inputValue, setInputValue] = useState<string>('')
  const [data, setData] = useState<ProductListDataProps>()
  const [isPending, startTransition] = useTransition()
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(debounceRef.current), [])

  const handlePageChange = (changeType: 'next' | 'prev') => {
    const newPage = changeType === 'next' ? page + 1 : page - 1
    if (changeType === 'next') {
      setPage(newPage)
    } else {
      setPage(newPage)
    }
    startTransition(async () => {
      const data = await getAllProductsForAdmin({
        query: inputValue,
        page: newPage,
      })
      setData(data)
    })
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setInputValue(value)
    if (value) {
      clearTimeout(debounceRef.current)
      debounceRef.current = setTimeout(() => {
        startTransition(async () => {
          const data = await getAllProductsForAdmin({ query: value, page: 1 })
          setData(data)
        })
      }, 500)
    } else {
      startTransition(async () => {
        const data = await getAllProductsForAdmin({ query: '', page })
        setData(data)
      })
    }
  }
  useEffect(() => {
    startTransition(async () => {
      const data = await getAllProductsForAdmin({ query: '' })
      setData(data)
    })
  }, [])

  return (
    <div>
      <div className='space-y-2'>
        <div className='flex-between flex-wrap gap-2'>
          <div className='flex flex-wrap items-center gap-2 '>
            <h1 className='font-bold text-lg'>{t('Products')}</h1>
            <div className='flex flex-wrap items-center  gap-2 '>
              <Input
                className='w-auto'
                type='text '
                value={inputValue}
                onChange={handleInputChange}
                placeholder={t('Filter name')}
              />

              {isPending ? (
                <p>{t('Loading')}</p>
              ) : (
                <p>
                  {data?.totalProducts === 0
                    ? t('No')
                    : `${data?.from}-${data?.to} of ${data?.totalProducts}`
                  }
                  {' '}{t('results')}
                </p>
              )}
            </div>
          </div>

          <Button asChild variant='default'>
            <Link href='/admin/products/create'>{t('Create Product')}</Link>
          </Button>
        </div>
        <div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Id')}</TableHead>
                <TableHead>{t('Name')}</TableHead>
                <TableHead className='text-left'>{t('Price')}</TableHead>
                <TableHead>{t('Category')}</TableHead>
                <TableHead>{t('Stock')}</TableHead>
                <TableHead>{t('Rating')}</TableHead>
                <TableHead>{t('Published')}</TableHead>
                <TableHead>{t('Expiry')}</TableHead>
                <TableHead>{t('Last Update')}</TableHead>
                <TableHead className='w-[100px]'>{t('Actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data?.products.map((product: IProduct) => (
                <TableRow key={product._id}>
                  <TableCell>{formatId(product._id)}</TableCell>
                  <TableCell>
                    <Link href={`/admin/products/${product._id}`}>
                      {product.name}
                    </Link>
                  </TableCell>
                  <TableCell className='text-left'>${product.price}</TableCell>
                  <TableCell>{product.category}</TableCell>
                  <TableCell>
                    <Badge
                      variant={isLowStock(product) ? 'destructive' : 'secondary'}
                    >
                      {product.countInStock}
                    </Badge>
                  </TableCell>
                  <TableCell>{product.avgRating}</TableCell>
                  <TableCell>{product.isPublished ? t('Yes') : t('No')}</TableCell>
                  <TableCell>
                    <ProductExpiryCell expiryDate={product.expiryDate} />
                  </TableCell>
                  <TableCell>
                    {formatDateTime(product.updatedAt).dateTime}
                  </TableCell>
                  <TableCell className='flex gap-1'>
                    <Button asChild variant='outline' size='sm'>
                      <Link href={`/admin/products/${product._id}`}>{t('Edit')}</Link>
                    </Button>
                    <Button asChild variant='outline' size='sm'>
                      <Link target='_blank' href={`/product/${product.slug}`}>
                        {t('View')}
                      </Link>
                    </Button>
                    <DeleteDialog
                      id={product._id}
                      action={deleteProduct}
                      callbackAction={() => {
                        startTransition(async () => {
                          const data = await getAllProductsForAdmin({
                            query: inputValue,
                          })
                          setData(data)
                        })
                      }}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {(data?.totalPages ?? 0) > 1 && (
            <div className='flex justify-center items-center gap-2 md:gap-8'>
              <Button
                variant='outline'
                onClick={() => handlePageChange('prev')}
                disabled={Number(page) <= 1}
                className='w-24'
              >
                <ChevronLeft /> {t('Previous')}
              </Button>
              {t('Page')} {page} {t('of')} {data?.totalPages}
              <Button
                variant='outline'
                onClick={() => handlePageChange('next')}
                disabled={Number(page) >= (data?.totalPages ?? 0)}
                className='w-24'
              >
                {t('Next')} <ChevronRight />
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default ProductList