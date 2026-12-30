import Image from 'next/image'
import { isCatalogWebp } from '@/lib/catalog-image'
import { Link } from '@/i18n/routing'
import React from 'react'
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'

import { IProduct } from '@/lib/db/models/product.model'
import { formatNumber, generateId, round2 } from '@/lib/utils'

import { storefrontVariant, storefrontImages } from '@/lib/product-variants'
import Rating from './rating'
import ProductPrice from './product-price'
import AddToCart from './add-to-cart'
import ImageHover from './image-hover'
import { Skeleton } from '@/components/ui/skeleton'

const ProductCard = ({
  product,
  hideBorder = false,
  hideDetails = false,
  hideAddToCart = false,
}: {
  product: IProduct
  hideDetails?: boolean
  hideBorder?: boolean
  hideAddToCart?: boolean
}) => {
  const defaultVariant = storefrontVariant(product.variants)
  const images = storefrontImages(product.images, defaultVariant?.image)
  const stock = defaultVariant?.countInStock ?? product.countInStock
  const cardPrice = defaultVariant?.price ?? product.price
  const cardListPrice = defaultVariant?.listPrice ?? product.listPrice
  // ProductImage () ==>links using product.slug , if  image >1 , use imageHover(usestate, timeout) if one image display normally.
  const ProductImage = () => (
    <Link href={`/product/${product.slug}`}>
      <div className="relative h-52">
        {images.length === 0 ? (
          <Skeleton className="h-full w-full" />
        ) : images.length > 1 ? (
          <ImageHover src={images[0]} hoverSrc={images[1]} alt={product.name} />
        ) : (
          <Image
            src={images[0]}
            alt={product.name}
            fill
            sizes="(max-width: 767px) 45vw, (max-width: 1200px) 32vw, 320px"
            unoptimized={isCatalogWebp(images[0])}
            className="object-contain"
          />
        )}
      </div>
    </Link>
  )
  //ProductDetail()==> brand, name, <rating {pass props}/>, how many Reviews? and formatNumber it, price () using <ProductPrice {pass props}/>,
  const ProductDetails = () => (
    <div className="flex-1 space-y-2">
      <p className="font-bold">{product.brand}</p>
      <Link
        href={`/product/${product.slug}`}
        className="overflow-hidden text-ellipsis"
        style={{
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
        }}
      >
        {product.name}
      </Link>
      {product.numReviews > 0 && <div className="flex flex-wrap gap-2 justify-center">
        <Rating rating={product.avgRating} />
        <span>({formatNumber(product.numReviews)})</span>
      </div>}

      <ProductPrice
        isDeal={product.tags.includes('todays-deal')}
        price={cardPrice}
        listPrice={cardListPrice}
        forListing
      />
    </div>
  )

  const AddButton = () => (
    <div className="w-full text-center">
      <AddToCart
        minimal
        item={{
          clientId: generateId(),
          product: product._id,
          size: defaultVariant?.size ?? product.sizes[0],
          color: defaultVariant?.color ?? product.colors[0],
          countInStock: defaultVariant?.countInStock ?? product.countInStock,
          name: product.name,
          slug: product.slug,
          category: product.category,
          price: round2(cardPrice),
          quantity: 1,
          image: defaultVariant?.image || images[0],
          returnPolicy: product.returnPolicy ?? 'return_and_refund',
          variantId: defaultVariant?.id,
          sku: defaultVariant?.sku,
          variantLabel: defaultVariant
            ? [defaultVariant.size, defaultVariant.color]
                .filter(Boolean)
                .join(' / ')
            : undefined,
          weight: defaultVariant?.weight ?? product.weight ?? 0,
        }}
      />
    </div>
  )
  return hideBorder ? (
    <div className="flex h-full min-w-0 flex-col">
      <ProductImage />
      {!hideDetails && (
        <>
          <div className="p-3 flex-1 text-center">
            <ProductDetails />
          </div>
          {!hideAddToCart && stock > 0 && <AddButton />}
        </>
      )}
    </div>
  ) : (
    <Card className="store-product flex h-full min-w-0 flex-col">
      <CardHeader className="p-3">
        <ProductImage />
      </CardHeader>
      {!hideDetails && (
        <>
          <CardContent className="p-3 flex-1  text-center">
            <ProductDetails />
          </CardContent>
          <CardFooter className="p-3">
            {!hideAddToCart && stock > 0 && <AddButton />}
          </CardFooter>
        </>
      )}
    </Card>
  )
}

export default ProductCard
