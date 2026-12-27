 'use client';

import { Resolver, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { updateProduct } from '@/lib/actions/product.actions';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { IProductInputForm } from '@/types';
import ProductFormUI from './product-form';
import { ProductInputFormSchema } from '@/lib/validator';
import { IProduct } from '@/lib/db/models/product.model';
import { useEffect } from 'react';
import { normalizeExpiryDate, toDateInputValue } from '@/lib/product-expiry';


const defaultValues: IProductInputForm = { 
    name: 'Sample Product',
    slug: 'sample-product',
    category: 'Sample Category',
    images: ['/images/p11-1.jpg'],
    brand: 'Sample Brand',
    description: 'This is a sample description of the product.',
    price: 99.99,
    listPrice: 0,
    countInStock: 15,
    lowStockThreshold: 5,
    weight: 0,
    expiryDate: '',
    numReviews: 0,
    avgRating: 0,
    numSales: 0,
    isPublished: false,
    taxCategory: 'S',
    exemptionReasonCode: '',
    returnPolicy: 'return_and_refund',
    tags: [],
    sizes: [],
    colors: [],
    variants: [],
    ratingDistribution: [],
    reviews: [],
 };

const toFormValues = (product: IProduct): IProductInputForm => ({
  ...defaultValues,
  ...product,
  taxCategory: product.taxCategory ?? 'S',
  exemptionReasonCode: product.exemptionReasonCode ?? '',
  returnPolicy: product.returnPolicy ?? 'return_and_refund',
  lowStockThreshold: product.lowStockThreshold ?? 5,
  expiryDate: toDateInputValue(product.expiryDate),
  variants: product.variants ?? [],
})

export const UpdateProductForm = ({    
    product,
    productId,
  }: {   
    product: IProduct
    productId: string
  }) => {
    const router = useRouter()
    const { toast } = useToast()

    const form = useForm<IProductInputForm>({
      // Zod 4 types coerced inputs as `unknown`; the runtime output matches the form.
      resolver: zodResolver(ProductInputFormSchema) as unknown as Resolver<IProductInputForm>,
      defaultValues: product ? toFormValues(product) : defaultValues,
  })

  const { reset } = form;
  
    useEffect(() => {
        if (product) {
        reset(toFormValues(product));
        }
    }, [product, reset]);

  const onSubmit = async (values: IProductInputForm) => {

        if (!productId) {
            router.push(`/admin/products`)
            return
          }

          const res = await updateProduct({
            ...values,
            expiryDate: normalizeExpiryDate(values.expiryDate),
            _id: productId,
          })
          if (!res.success) {
            toast({
              variant: 'destructive',
              description: res.message,
            })
          } else {
            router.push(`/admin/products`)
          }
        }

    return <ProductFormUI form={form} onSubmit={onSubmit} isSubmitting={form.formState.isSubmitting} type="Update" />;
};
