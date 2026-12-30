'use client'

import { useState } from 'react'
import Image from 'next/image'
import { isCatalogWebp } from '@/lib/catalog-image'
import { ImageOffIcon } from 'lucide-react'
import Zoom from 'react-medium-image-zoom'
import 'react-medium-image-zoom/dist/styles.css'

export default function ProductGallery({
  images,
  name,
}: {
  images: string[]
  name: string
}) {
  const [selected, setSelected] = useState(0)
  const active = images[selected] ? selected : 0
  const currentImage = images[active]
  return (
    <div className="flex min-w-0 flex-col gap-3 lg:flex-row">
      <div className="min-w-0 flex-1">
        {currentImage ? (
          <Zoom>
            <div className="relative aspect-square w-full max-h-[500px]">
              <Image
                src={currentImage}
                unoptimized={isCatalogWebp(currentImage)}
                alt={name}
                fill
                sizes="(min-width: 768px) 40vw, 94vw"
                className="object-contain"
                priority={active === 0}
              />
            </div>
          </Zoom>
        ) : (
          <div className="flex aspect-square items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <ImageOffIcon className="h-16 w-16" aria-hidden />
          </div>
        )}
      </div>
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto p-1 lg:order-first lg:max-h-[500px] lg:flex-col lg:overflow-y-auto">
          {images.map((image, index) => (
            <button
              key={image}
              type="button"
              aria-pressed={index === active}
              aria-label={`${name} (${index + 1}/${images.length})`}
              onClick={() => setSelected(index)}
              className={`size-14 shrink-0 overflow-hidden rounded-lg bg-white ${active === index ? 'ring-2 ring-primary' : 'ring-1 ring-border'}`}
            >
              <Image
                src={image}
                alt=""
                width={56}
                height={56}
                className="size-full object-contain"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
