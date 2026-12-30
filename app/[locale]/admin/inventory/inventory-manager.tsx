'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/use-toast'
import { adjustInventory } from '@/lib/actions/inventory.actions'
import type {
  InventoryReconciliationIssue,
  InventoryReconciliationReport,
} from '@/lib/inventory/reconciliation'
import type {
  ProductExpiryAlertStatus,
  ProductExpiryStatus,
} from '@/lib/product-expiry'
import { formatId } from '@/lib/utils'

const ISSUE_LABEL_KEYS: Record<
  InventoryReconciliationIssue['code'],
  string
> = {
  stock_total_mismatch: 'Product total differs from the sum of variant stock',
  ledger_mismatch: 'Stock differs from the inventory ledger',
  sales_mismatch: 'Recorded sales differ from paid order units',
  negative_stock: 'Stock cannot be negative',
  missing_product: 'Order or reservation references a missing product',
  unknown_variant: 'Order or reservation references a missing variant',
  reservation_missing_order: 'Reservation references a missing order',
  reservation_state_mismatch:
    'Reservation state does not match its order',
  reservation_quantity_mismatch:
    'Reserved quantity does not match the order items',
  expired_reservation: 'Reservation has expired but is still held',
  missing_reservation: 'Open unpaid order has no active reservation',
}

type InventoryProduct = {
  _id: string
  name: string
  countInStock: number
  expiryDate: string
  expiryStatus: ProductExpiryStatus
  variants: {
    id: string
    sku: string
    label: string
    countInStock: number
  }[]
}

type ExpiryAlertRow = {
  productId: string
  productName: string
  slug: string
  expiryDate: string
  status: ProductExpiryAlertStatus
  stock: number
}

type LowStockRow = {
  productId: string
  productName: string
  slug: string
  variantId: string
  sku: string
  variantLabel: string
  stock: number
  threshold: number
}

type AdjustmentRow = {
  _id: string
  productName: string
  variantLabel?: string
  sku?: string
  previousStock: number
  newStock: number
  quantityChange: number
  source: string
  reason?: string
  note?: string
  actorEmail?: string
  orderId?: string
  createdAt: string
}

export default function InventoryManager({
  products,
  lowStock,
  expiryAlerts,
  adjustments,
  reconciliation,
}: {
  products: InventoryProduct[]
  lowStock: LowStockRow[]
  expiryAlerts: ExpiryAlertRow[]
  adjustments: AdjustmentRow[]
  reconciliation: InventoryReconciliationReport
}) {
  const t = useTranslations()
  const router = useRouter()
  const { toast } = useToast()
  const [productId, setProductId] = useState(products[0]?._id ?? '')
  const [variantId, setVariantId] = useState('')
  const [quantityChange, setQuantityChange] = useState('')
  const [reason, setReason] = useState('stock_count')
  const [note, setNote] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  const selectedProduct = useMemo(
    () => products.find((product) => product._id === productId),
    [productId, products]
  )

  const onSubmit = async () => {
    setIsSaving(true)
    const result = await adjustInventory({
      productId,
      variantId: variantId || undefined,
      quantityChange: Number(quantityChange),
      reason,
      note,
    })
    setIsSaving(false)
    toast({
      description: result.message,
      variant: result.success ? 'default' : 'destructive',
    })
    if (result.success) {
      setQuantityChange('')
      setNote('')
      router.refresh()
    }
  }

  return (
    <div className='space-y-4'>
      <div className='grid gap-4 lg:grid-cols-3'>
        <Card>
          <CardHeader>
            <CardTitle>{t('Adjust stock')}</CardTitle>
          </CardHeader>
          <CardContent className='space-y-3'>
            <div className='space-y-1'>
              <Label>{t('Product')}</Label>
              <Select
                value={productId}
                onValueChange={(value) => {
                  setProductId(value)
                  setVariantId('')
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t('Select a product')} />
                </SelectTrigger>
                <SelectContent>
                  {products.map((product) => (
                    <SelectItem key={product._id} value={product._id}>
                      {product.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedProduct &&
              selectedProduct.expiryStatus !== 'not_applicable' && (
                <div className='flex flex-wrap items-center gap-2 text-sm'>
                  <span className='text-muted-foreground'>
                    {t('Expiry date')}:
                  </span>
                  <span>{selectedProduct.expiryDate || '—'}</span>
                  {selectedProduct.expiryStatus === 'expired' && (
                    <Badge variant='destructive'>{t('Expired')}</Badge>
                  )}
                  {selectedProduct.expiryStatus === 'expiring_soon' && (
                    <Badge
                      variant='outline'
                      className='border-amber-500 text-amber-600 dark:text-amber-400'
                    >
                      {t('Expiring soon')}
                    </Badge>
                  )}
                </div>
              )}

            <div className='space-y-1'>
              <Label>{t('Variant')}</Label>
              <Select
                value={variantId || '__none__'}
                onValueChange={(value) =>
                  setVariantId(value === '__none__' ? '' : value)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder={t('Select a variant')} />
                </SelectTrigger>
                <SelectContent>
                  {selectedProduct?.variants.length ? (
                    selectedProduct.variants.map((variant) => (
                      <SelectItem key={variant.id} value={variant.id}>
                        {variant.label || variant.sku} ({variant.countInStock})
                      </SelectItem>
                    ))
                  ) : (
                    <SelectItem value='__none__'>{t('Default stock')}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className='space-y-1'>
              <Label>{t('Quantity change')}</Label>
              <Input
                type='number'
                placeholder={t('Use a negative number to remove stock')}
                value={quantityChange}
                onChange={(event) => setQuantityChange(event.target.value)}
              />
            </div>

            <div className='space-y-1'>
              <Label>{t('Reason')}</Label>
              <Select value={reason} onValueChange={setReason}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='stock_count'>{t('Stock count')}</SelectItem>
                  <SelectItem value='received'>{t('Stock received')}</SelectItem>
                  <SelectItem value='damaged'>{t('Damaged stock')}</SelectItem>
                  <SelectItem value='returned'>{t('Returned stock')}</SelectItem>
                  <SelectItem value='correction'>{t('Correction')}</SelectItem>
                  <SelectItem value='other'>{t('Other')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className='space-y-1'>
              <Label>{t('Note')}</Label>
              <Textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder={t('Optional note')}
              />
            </div>

            <Button
              type='button'
              onClick={onSubmit}
              disabled={
                isSaving ||
                !productId ||
                !quantityChange ||
                Number(quantityChange) === 0 ||
                (Boolean(selectedProduct?.variants.length) && !variantId)
              }
            >
              {isSaving ? t('Saving') : t('Save adjustment')}
            </Button>
          </CardContent>
        </Card>

        <Card className='lg:col-span-2'>
          <CardHeader>
            <CardTitle>
              {t('Low stock alerts')} ({lowStock.length})
            </CardTitle>
          </CardHeader>
          <CardContent className='overflow-x-auto'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('Product')}</TableHead>
                  <TableHead>{t('Variant')}</TableHead>
                  <TableHead className='text-end'>{t('Stock')}</TableHead>
                  <TableHead className='text-end'>{t('Threshold')}</TableHead>
                  <TableHead>{t('Actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lowStock.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className='text-muted-foreground'>
                      {t('No low-stock products')}
                    </TableCell>
                  </TableRow>
                )}
                {lowStock.map((row) => (
                  <TableRow key={`${row.productId}-${row.variantId}`}>
                    <TableCell>
                      <Link
                        href={`/admin/products/${row.productId}`}
                        className='underline'
                      >
                        {row.productName}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {row.variantLabel || row.sku || t('Default')}
                    </TableCell>
                    <TableCell className='text-end'>
                      <Badge variant={row.stock === 0 ? 'destructive' : 'secondary'}>
                        {row.stock}
                      </Badge>
                    </TableCell>
                    <TableCell className='text-end'>{row.threshold}</TableCell>
                    <TableCell>
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={() => {
                          setProductId(row.productId)
                          setVariantId(row.variantId)
                        }}
                      >
                        {t('Adjust')}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('Inventory reconciliation')}</CardTitle>
          <p className='text-muted-foreground text-sm'>
            {t(
              'Compare available stock, active reservations and sold units to detect drift'
            )}
          </p>
        </CardHeader>
        <CardContent className='space-y-4'>
          <div className='grid gap-3 sm:grid-cols-4'>
            {[
              { label: t('Stock'), value: reconciliation.summary.stock },
              { label: t('Reserved'), value: reconciliation.summary.reserved },
              { label: t('Sold'), value: reconciliation.summary.sold },
              { label: t('Issues'), value: reconciliation.summary.issues },
            ].map((item) => (
              <div key={item.label} className='rounded-md border p-3'>
                <div className='text-muted-foreground text-xs'>
                  {item.label}
                </div>
                <div className='text-2xl font-semibold'>{item.value}</div>
              </div>
            ))}
          </div>

          {reconciliation.issues.length === 0 ? (
            <p className='text-sm text-green-700 dark:text-green-400'>
              {t('No inventory drift detected')}
            </p>
          ) : (
            <div className='space-y-2'>
              <h3 className='font-medium'>
                {t('Reconciliation issues')} ({reconciliation.issues.length})
              </h3>
              <div className='overflow-x-auto'>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('Product')}</TableHead>
                      <TableHead>{t('Variant')}</TableHead>
                      <TableHead>{t('Issues')}</TableHead>
                      <TableHead className='text-end'>
                        {t('Expected')}
                      </TableHead>
                      <TableHead className='text-end'>{t('Actual')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {reconciliation.issues.map((issue, index) => (
                      <TableRow
                        key={`${issue.code}-${issue.productId}-${issue.variantId}-${issue.orderId ?? ''}-${index}`}
                      >
                        <TableCell>
                          {issue.productName || issue.productId}
                          {issue.orderId ? (
                            <Link
                              href={`/admin/orders/${issue.orderId}`}
                              className='block text-xs underline'
                            >
                              {formatId(issue.orderId)}
                            </Link>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          {issue.variantLabel ||
                            issue.sku ||
                            issue.variantId ||
                            t('Default')}
                        </TableCell>
                        <TableCell>
                          <Badge variant='destructive'>
                            {t(ISSUE_LABEL_KEYS[issue.code])}
                          </Badge>
                        </TableCell>
                        <TableCell className='text-end'>
                          {issue.expected ?? '—'}
                        </TableCell>
                        <TableCell className='text-end'>
                          {issue.actual ?? '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          <div className='space-y-2'>
            <h3 className='font-medium'>
              {t('Stock, reservations and sales')}
            </h3>
            <div className='max-h-96 overflow-auto'>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('Product')}</TableHead>
                    <TableHead>{t('Variant')}</TableHead>
                    <TableHead className='text-end'>{t('Stock')}</TableHead>
                    <TableHead className='text-end'>{t('Reserved')}</TableHead>
                    <TableHead className='text-end'>{t('Sold')}</TableHead>
                    <TableHead className='text-end'>
                      {t('Expected stock')}
                    </TableHead>
                    <TableHead>{t('Status')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reconciliation.rows.map((row) => (
                    <TableRow key={row.key}>
                      <TableCell>
                        <Link
                          href={`/admin/products/${row.productId}`}
                          className='underline'
                        >
                          {row.productName}
                        </Link>
                      </TableCell>
                      <TableCell>
                        {row.variantLabel || row.sku || t('Default')}
                      </TableCell>
                      <TableCell className='text-end'>{row.stock}</TableCell>
                      <TableCell className='text-end'>
                        {row.reserved}
                      </TableCell>
                      <TableCell className='text-end'>{row.sold}</TableCell>
                      <TableCell className='text-end'>
                        {row.expectedStock ?? '—'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={row.healthy ? 'secondary' : 'destructive'}
                        >
                          {row.healthy ? t('Healthy') : t('Issues')}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {t('Expiry alerts')} ({expiryAlerts.length})
          </CardTitle>
        </CardHeader>
        <CardContent className='overflow-x-auto'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Product')}</TableHead>
                <TableHead>{t('Expiry date')}</TableHead>
                <TableHead>{t('Status')}</TableHead>
                <TableHead className='text-end'>{t('Stock')}</TableHead>
                <TableHead>{t('Actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expiryAlerts.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className='text-muted-foreground'>
                    {t('No expiring or expired products')}
                  </TableCell>
                </TableRow>
              )}
              {expiryAlerts.map((row) => (
                <TableRow key={row.productId}>
                  <TableCell>
                    <Link
                      href={`/admin/products/${row.productId}`}
                      className='underline'
                    >
                      {row.productName}
                    </Link>
                  </TableCell>
                  <TableCell>{row.expiryDate}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        row.status === 'expired' ? 'destructive' : 'outline'
                      }
                      className={
                        row.status === 'expiring_soon'
                          ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                          : undefined
                      }
                    >
                      {row.status === 'expired'
                        ? t('Expired')
                        : t('Expiring soon')}
                    </Badge>
                  </TableCell>
                  <TableCell className='text-end'>
                    <Badge variant={row.stock === 0 ? 'destructive' : 'secondary'}>
                      {row.stock}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Button
                      size='sm'
                      variant='outline'
                      onClick={() => {
                        setProductId(row.productId)
                        setVariantId('')
                      }}
                    >
                      {t('Adjust')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('Recent inventory adjustments')}</CardTitle>
        </CardHeader>
        <CardContent className='overflow-x-auto'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Date')}</TableHead>
                <TableHead>{t('Product')}</TableHead>
                <TableHead>{t('Variant')}</TableHead>
                <TableHead className='text-end'>{t('Change')}</TableHead>
                <TableHead className='text-end'>{t('Stock')}</TableHead>
                <TableHead>{t('Source')}</TableHead>
                <TableHead>{t('Reason')}</TableHead>
                <TableHead>{t('By')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {adjustments.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className='text-muted-foreground'>
                    {t('No inventory adjustments yet')}
                  </TableCell>
                </TableRow>
              )}
              {adjustments.map((row) => (
                <TableRow key={row._id}>
                  <TableCell>
                    {new Date(row.createdAt).toLocaleString()}
                  </TableCell>
                  <TableCell>
                    {row.productName}
                    <span className='text-muted-foreground block text-xs'>
                      {formatId(row._id)}
                    </span>
                    {row.orderId && (
                      <Link
                        href={`/admin/orders/${row.orderId}`}
                        className='block text-xs underline'
                      >
                        {formatId(row.orderId)}
                      </Link>
                    )}
                  </TableCell>
                  <TableCell>
                    {row.variantLabel || row.sku || t('Default')}
                  </TableCell>
                  <TableCell
                    className={`text-end ${
                      row.quantityChange < 0 ? 'text-red-600' : 'text-green-700'
                    }`}
                  >
                    {row.quantityChange > 0 ? '+' : ''}
                    {row.quantityChange}
                  </TableCell>
                  <TableCell className='text-end'>
                    {row.previousStock} → {row.newStock}
                  </TableCell>
                  <TableCell>{row.source.replaceAll('_', ' ')}</TableCell>
                  <TableCell>
                    {row.reason?.replaceAll('_', ' ')}
                    {row.note ? (
                      <span className='text-muted-foreground block text-xs'>
                        {row.note}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>{row.actorEmail || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
