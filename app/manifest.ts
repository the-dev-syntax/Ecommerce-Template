import type { MetadataRoute } from 'next'

import { businessStartingInfo as info } from '@/lib/business-starting-info'

export default function manifest(): MetadataRoute.Manifest {
  const name = process.env.NEXT_PUBLIC_APP_NAME || info.identity.publicNameEn
  return {
    name,
    short_name: name,
    description:
      process.env.NEXT_PUBLIC_APP_DESCRIPTION || info.copy.seoDescription,
    start_url: '/',
    display: 'standalone',
    background_color: '#faf9f5',
    theme_color: info.branding.primaryColor,
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  }
}
