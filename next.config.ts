import type { NextConfig } from "next";
import withNextIntl from 'next-intl/plugin'
import { assertValidBetaConfig } from './lib/beta-guard'
import { isBetaDeployment } from './lib/deployment-profile'

const isBeta = isBetaDeployment(process.env)
if (isBeta) assertValidBetaConfig(process.env)

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  {
    key: 'Content-Security-Policy',
    value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
  },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=()',
  },
  { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
]

if (process.env.NODE_ENV === 'production') {
  securityHeaders.push({
    key: 'Strict-Transport-Security',
    value: 'max-age=31536000; includeSubDomains',
  })
}

if (isBeta) {
  securityHeaders.push({
    key: 'X-Robots-Tag',
    value: 'noindex, nofollow, noarchive',
  })
}

const nextConfig: NextConfig = withNextIntl()({
  poweredByHeader: false,
  // Lint is enforced by its own CI step (`npm run lint`) so the production
  // build does not spawn ESLint alongside TypeScript/page-data workers.
  eslint: { ignoreDuringBuilds: true },
  experimental: {
    // Keep production builds within constrained-RAM machines/CI runners:
    // one compile/page-data worker avoids spawning one Node worker per CPU.
    cpus: 1,
    workerThreads: false,
    webpackBuildWorker: false,
    memoryBasedWorkersCount: true,
    staticGenerationMaxConcurrency: 1,
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ]
  },
  async redirects() {
    return [
      {
        // Legacy social previews and cached links still request this path.
        source: '/og-preview.jpg',
        destination: '/opengraph-image.png',
        permanent: true,
      },
    ]
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'utfs.io',
        port: '',
      },
      {
      protocol: 'https',
      hostname: '*.ufs.sh',
      port: '',
    },
    ],
  },
})

export default nextConfig;