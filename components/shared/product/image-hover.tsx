'use client'

import Image from 'next/image'
import { isCatalogWebp } from '@/lib/catalog-image'
import { useState } from 'react'

export default function ImageHover({ src, hoverSrc, alt }: {
  src: string
  hoverSrc: string
  alt: string
}) {
  const [hovered, setHovered] = useState(false)
  const [loaded, setLoaded] = useState('')
  const sizes = '(max-width: 767px) 45vw, (max-width: 1200px) 32vw, 320px'
  return (
    <div className="relative h-full" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <Image src={src} unoptimized={isCatalogWebp(src)} alt={alt} fill sizes={sizes} className="object-contain" />
      {(hovered || loaded === hoverSrc) && (
        <Image src={hoverSrc} unoptimized={isCatalogWebp(hoverSrc)} alt="" fill sizes={sizes}
          onLoad={() => setLoaded(hoverSrc)}
          className="bg-white object-contain motion-safe:transition-opacity"
          style={{ opacity: hovered && loaded === hoverSrc ? 1 : 0 }}
        />
      )}
    </div>
  )
}
