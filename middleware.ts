import NextAuth from 'next-auth'
import authConfig from './auth.config'
import createMiddleware from 'next-intl/middleware'
import { routing } from './i18n/routing'
import { splitLocaleFromPathname } from './lib/locale-path'


const publicPages = [
  '/',
  '/search',
  '/sign-in',
  '/sign-up',
  '/cart',
  '/cart/(.*)',
  '/product/(.*)',
  '/page/(.*)',
  '/verify-email',
  '/forgot-password',
  '/reset-password'
  // (/secret requires auth)
]

// Routes that require a session. Keep this list explicit: any other
// non-public path is an unknown route and is passed to next-intl so it renders
// a 404 instead of bouncing guests to the sign-in page.
const protectedPages = ['/account', '/admin', '/checkout', '/invoice']
// Subset that also requires a verified email address.
const verificationRequiredPages = ['/account', '/checkout', '/invoice']

function matchesPrefix(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

const intlMiddleware = createMiddleware(routing)
const { auth } = NextAuth(authConfig)

const maintenanceCopy: Record<string, { title: string; body: string }> = {
  'en-US': {
    title: 'We are temporarily unavailable',
    body: 'Our store is undergoing scheduled maintenance. Please check back shortly.',
  },
  ar: {
    title: 'المتجر غير متاح مؤقتاً',
    body: 'يجري المتجر أعمال صيانة مجدولة. يرجى المحاولة مرة أخرى بعد قليل.',
  },
  fr: {
    title: 'Nous sommes temporairement indisponibles',
    body: 'Notre boutique est en maintenance planifiée. Veuillez revenir dans quelques instants.',
  },
}

function maintenanceResponse(locale: string) {
  const copy = maintenanceCopy[locale] ?? maintenanceCopy['en-US']
  const dir = locale === 'ar' ? 'rtl' : 'ltr'
  const html = `<!doctype html>
<html lang="${locale}" dir="${dir}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>${copy.title}</title>
<style>
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#0f172a;color:#f8fafc;padding:24px}
main{max-width:560px;text-align:center}
h1{font-size:1.75rem;margin:0 0 12px}
p{line-height:1.6;color:#cbd5e1;margin:0}
</style>
</head>
<body><main><h1>${copy.title}</h1><p>${copy.body}</p></main></body>
</html>`
  return new Response(html, {
    status: 503,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': '300',
      'X-Robots-Tag': 'noindex',
    },
  })
}

async function isMaintenanceMode(origin: string) {
  try {
    const response = await fetch(new URL('/api/maintenance', origin), {
      cache: 'no-store',
      signal: AbortSignal.timeout(1500),
    })
    if (!response.ok) return false
    const data = (await response.json()) as { maintenance?: boolean }
    return data.maintenance === true
  } catch {
    // Fail open: a status-endpoint outage must not block the storefront.
    return false
  }
}

export default auth(async (req) => {
  const { pathname } = req.nextUrl

  // Anchor the locale to the first path segment. A plain startsWith('/fr')
  // wrongly matched routes such as /friends-page or /archives.
  const { locale, pathnameWithoutLocale } = splitLocaleFromPathname(
    pathname,
    routing.locales,
    routing.defaultLocale
  )

  // Maintenance mode: public pages return a controlled 503 while admins can
  // still sign in and browse. /sign-in stays open so an admin can authenticate.
  const maintenance = await isMaintenanceMode(req.nextUrl.origin)
  if (
    maintenance &&
    req.auth?.user?.role !== 'admin' &&
    !matchesPrefix(pathnameWithoutLocale, '/sign-in')
  ) {
    return maintenanceResponse(locale)
  }

  const publicPathnameRegex = RegExp(
    `^(${publicPages
      .flatMap((p) => (p === '/' ? ['', '/'] : p))
      .join('|')})/?$`,
    'i'
  )
  const isPublicPage = publicPathnameRegex.test(pathnameWithoutLocale)

  if (isPublicPage) return intlMiddleware(req)

  const isProtectedPage = protectedPages.some((prefix) =>
    matchesPrefix(pathnameWithoutLocale, prefix)
  )

  // Unknown routes: let next-intl resolve the locale so the app renders its
  // 404 page (previously every typo redirected guests to sign-in).
  if (!isProtectedPage) return intlMiddleware(req)

  const session = req.auth

  // No auth → redirect and preserve the attempted page in the callback.
  if (!session || !session.user) {
    // With localePrefix: 'as-needed' the default locale must not be prefixed,
    // otherwise next-intl answers with an extra 308 hop.
    const signInPath =
      locale === routing.defaultLocale ? '/sign-in' : `/${locale}/sign-in`
    const newUrl = new URL(
      `${signInPath}?callbackUrl=${encodeURIComponent(pathname)}`,
      req.nextUrl.origin
    )
    return Response.redirect(newUrl)
  }

  if (matchesPrefix(pathnameWithoutLocale, '/admin')) {
    if (session.user.role !== 'admin') {
      const homeUrl = locale === routing.defaultLocale ? '/' : `/${locale}`
      return Response.redirect(new URL(homeUrl, req.nextUrl.origin))
    }
    // Admin accounts must enrol a second factor before reaching the dashboard.
    if (!session.user.twoFactorEnabled) {
      const securityPath = `${
        locale === routing.defaultLocale ? '' : `/${locale}`
      }/account/manage/security?required=1`
      return Response.redirect(new URL(securityPath, req.nextUrl.origin))
    }
  }

  const requiresVerification = verificationRequiredPages.some((prefix) =>
    matchesPrefix(pathnameWithoutLocale, prefix)
  )

  if (requiresVerification && !session.user.emailVerified) {
    const verifyPath =
      locale === routing.defaultLocale
        ? '/verify-email'
        : `/${locale}/verify-email`
    const newUrl = new URL(
      `${verifyPath}?callbackUrl=${encodeURIComponent(pathname)}`,
      req.nextUrl.origin
    )
    return Response.redirect(newUrl)
  }

  return intlMiddleware(req)
})

export const config = {
  matcher: [
    // Match all pathnames except:
    // - /api (API routes)
    // - /_next (Next.js internals)
    // - /_vercel (Vercel internals)
    // - /favicon.ico, /sitemap.xml, /robots.txt (static files)
    // - Files with extensions (images, fonts, etc.)
    '/((?!api|_next|_vercel|favicon.ico|sitemap.xml|robots.txt|.*\\..*).*)',
  ],
}
