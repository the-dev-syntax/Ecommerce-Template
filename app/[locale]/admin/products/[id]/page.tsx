import { notFound } from 'next/navigation'

import { getProductById } from '@/lib/actions/product.actions'
import { getProductExpiryStatus, toDateInputValue } from '@/lib/product-expiry'
import Link from 'next/link'
import { UpdateProductForm } from '../UpdateProducts'
import { getTranslations } from 'next-intl/server'


export async function generateMetadata(){
   const t = await getTranslations()
   return {
     title: t('Edit Product'),
   }
}


const UpdateProduct = async (props: {
  params: Promise<{
    id: string
  }>
}) => {
  const params = await props.params
  const { id } = params
  const t = await getTranslations()

  const product = await getProductById(id)
  if (!product) notFound()
  const expiryStatus = getProductExpiryStatus(product.expiryDate)
  const expiryDateLabel = toDateInputValue(product.expiryDate)
  return (
    <main className='max-w-6xl mx-auto p-4'>
      <div className='flex mb-4'>
        <Link href='/admin/products'>{t('Products')}</Link>
        <span className='mx-1'>›</span>
        <Link href={`/admin/products/${product._id}`}>{product._id}</Link>
        <Link href={`/admin/products/${product._id}`}>{product.name}</Link>
      </div>

      {expiryStatus === 'expired' && (
        <div className='mb-4 rounded-md border border-destructive bg-destructive/10 p-3 text-sm font-medium text-destructive'>
          {t('This product has expired')} — {expiryDateLabel}
        </div>
      )}
      {expiryStatus === 'expiring_soon' && (
        <div className='mb-4 rounded-md border border-amber-500 bg-amber-50 p-3 text-sm font-medium text-amber-800 dark:bg-amber-950/30 dark:text-amber-300'>
          {t('Expiring soon')} — {expiryDateLabel}
        </div>
      )}

      <div className='my-8'>
        <UpdateProductForm product={product} productId={product._id} />
      </div>
    </main>
  )
}

export default UpdateProduct