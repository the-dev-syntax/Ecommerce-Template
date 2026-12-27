 'use client';

import { Resolver, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createProduct } from '@/lib/actions/product.actions';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import { IProductInputForm } from '@/types';
import ProductFormUI from './product-form';
import { ProductInputFormSchema } from '@/lib/validator';
import { normalizeExpiryDate } from '@/lib/product-expiry';


const defaultValues: IProductInputForm = { 
        name: '',
        slug: '',
        category: '',
        images: [],
        brand: '',
        description: '',
        price: 0,
        listPrice: 0,
        countInStock: 0,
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
        tags: ['new-arrival'],
        sizes: [],
        colors: [],
        variants: [],
        ratingDistribution: [],
        reviews: [],
 };

export const CreateProductForm = () => {
  const router = useRouter()

  const { toast } = useToast()

  const form = useForm<IProductInputForm >({
    // Zod 4 types coerced inputs as `unknown`; the runtime output matches the form.
    resolver: zodResolver(ProductInputFormSchema) as unknown as Resolver<IProductInputForm>,
    defaultValues,
  })


  const onSubmit = async (values: IProductInputForm) => {
        const res = await createProduct({
          ...values,
          expiryDate: normalizeExpiryDate(values.expiryDate),
        })

        if (!res.success) {
          toast({
            variant: 'destructive',
            description: res.message,
          })
        } else {
          toast({
            description: res.message,
          })
          router.push(`/admin/products`)
        }
      } 
      // ProductFormUI in product-form.tsx
  return <ProductFormUI form={form} onSubmit={onSubmit} isSubmitting={form.formState.isSubmitting} type="Create" />;
};
