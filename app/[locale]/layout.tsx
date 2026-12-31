import '../globals.css'
import ClientProviders from '@/components/shared/client-providers'
import { getDirection } from '@/i18n-config'
import { NextIntlClientProvider } from 'next-intl'
import { getMessages } from 'next-intl/server'
import { routing } from '@/i18n/routing'
import { notFound } from 'next/navigation'
import { getSetting } from '@/lib/actions/setting.actions'
import { cookies } from 'next/headers'
import { Metadata } from 'next/types'
import CookieConsentBanner from '@/components/shared/cookie-consent-banner'
import {
  fontStack,
  getBrandPalette,
  hexForeground,
  hexToHsl,
} from '@/lib/colors'
import { getSiteUrl } from '@/lib/env'
import { isBetaDeployment } from '@/lib/deployment-profile'
import { absoluteSiteUrl, resolveOgImage } from '@/lib/seo-url'
import { resolveCurrency } from '@/lib/currency'
import { auth } from '@/auth'
import StructuredData from '@/components/shared/structured-data'
import {
  getLocalizedCopy,
  resolveSeoDescription,
  resolveStoreAddress,
  resolveStoreSlogan,
} from '@/lib/business-starting-info'

// Force dynamic rendering - required because layout uses database calls and cookies
export const dynamic = 'force-dynamic'

export async function generateMetadata(props: {
  params:  Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await props.params
  const setting = await getSetting()
  const {
    site: { slogan, name, description, url },
    seo,
  } = setting

  const defaultTitle = seo.titleTemplate || `%s | ${name}`
  const seoDescription = resolveSeoDescription(
    locale,
    seo.defaultDescription || description
  )
  const siteUrl = getSiteUrl(url)
  const ogImage = resolveOgImage(seo.ogImage)
  const icon = setting.brand.favicon || '/favicon.ico'
  const isBeta = isBetaDeployment()

  return {
    title: {
      template: defaultTitle,
      default: `${name}. ${resolveStoreSlogan(locale, slogan)}`,
    },
    description: seoDescription,
    metadataBase: new URL(siteUrl),
    manifest: '/manifest.webmanifest',
    icons: {
      icon,
      apple: '/icons/apple-touch-icon.png',
    },
    robots: isBeta
      ? {
          index: false,
          follow: false,
          googleBot: {
            index: false,
            follow: false,
          },
        }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
          },
        },
    // --- Open Graph (for Facebook, Pinterest, etc.) ---
    // Each public route sets its own canonical and page-level Open Graph data;
    // this layout only supplies defaults for routes that do not.
    openGraph: {
      title: {
        template: defaultTitle,
        default: `${name} | ${slogan}`,
      },
      description: seoDescription,
      siteName: name,
      images: [
        {
          url: absoluteSiteUrl(siteUrl, ogImage),
          width: 1200,
          height: 630,
          alt: `Default Open Graph image for ${name}`,
        },
      ],
      locale: locale, // Important for i18n
      type: 'website',
    },
    // --- Twitter Card ---
    twitter: {
      card: 'summary_large_image',
      site: seo.twitterHandle || undefined,
      title: {
        template: defaultTitle,
        default: `${name} | ${slogan}`,
      },
      description: seoDescription,
      images: [absoluteSiteUrl(siteUrl, ogImage)],
    },
    // Optional: other useful tags
    // themeColor: '#ffffff',
    // manifest: '/manifest.json',
  }
}

export default async function AppLayout({
  params,
  children,
}: {
  // params: { locale: string }
  params: Promise<{ locale: string }>
  children: React.ReactNode
}) {
  const setting = await getSetting()
  const currencyCookie = (await cookies()).get('currency')?.value
  const currency = resolveCurrency(
    setting.availableCurrencies,
    currencyCookie,
    setting.defaultCurrency
  )

  // The owner id drives the cart-owner sync so a cart persisted on a shared
  // browser cannot outlive its signed-in owner.
  const session = await auth()
  const ownerId = session?.user?.id

  const { locale } = await params
  const localizedCopy = getLocalizedCopy(locale)
  // Ensure that the incoming `locale` is valid
  if (!(routing.locales as readonly string[]).includes(locale)) {
    notFound()
  }
  const messages = await getMessages()
  const palette = getBrandPalette(
    setting.brand.primaryColor,
    setting.brand.accentColor
  )
  const primaryHsl = hexToHsl(setting.brand.primaryColor) ?? '203 61% 32%'
  const isBeta = isBetaDeployment()

  const siteUrl = getSiteUrl(setting.site.url)
  const logoUrl = absoluteSiteUrl(
    siteUrl,
    setting.site.logo || setting.brand.logoDark
  )
  const localizedAddress = resolveStoreAddress(locale, setting.site.address)
  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: setting.site.name,
      description: localizedCopy.shortBio,
      url: siteUrl,
      logo: logoUrl,
      email: setting.site.email || undefined,
      telephone: setting.site.phone || undefined,
      address: localizedAddress
        ? {
            '@type': 'PostalAddress',
            streetAddress: localizedAddress,
            addressCountry: setting.seller?.country || 'SA',
          }
        : undefined,
      sameAs: (setting.brand.socialLinks ?? [])
        .map((link) => link.url)
        .filter(Boolean),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: setting.site.name,
      url: siteUrl,
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${siteUrl}/search?q={search_term_string}`,
        },
        'query-input': 'required name=search_term_string',
      },
    },
  ]

  return (
    <html
      lang={locale}
      dir={getDirection(locale) === 'rtl' ? 'rtl' : 'ltr'}
      suppressHydrationWarning
      style={
        {
          '--primary': palette.light['--primary'],
          '--primary-foreground': palette.light['--primary-foreground'],
          '--ring': palette.light['--ring'],
          '--brand': primaryHsl,
          '--brand-foreground': hexForeground(setting.brand.primaryColor),
          '--brand-accent': palette.light['--brand-accent'],
        } as React.CSSProperties
      }
    >
      <body
        className='min-h-screen antialiased'
        style={{ fontFamily: fontStack(setting.brand.fontFamily) }}
      >
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ClientProviders
            setting={{ ...setting, currency }}
            ownerId={ownerId}
          >
            {isBeta && (
              <div
                role='status'
                className='bg-primary px-3 py-2 text-center text-xs font-medium text-primary-foreground'
              >
                {locale === 'ar'
                  ? 'نسخة تجريبية فقط — لا توجد مدفوعات أو طلبات حقيقية'
                  : locale === 'fr'
                    ? 'Site de test uniquement — aucun paiement ni envoi réel'
                    : 'Test store only — no real payments or deliveries'}
              </div>
            )}
            {children}
            <StructuredData data={structuredData} />
            <CookieConsentBanner />
          </ClientProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
