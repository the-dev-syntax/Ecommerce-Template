'use client'

import Link from 'next/link'
import { useEffect } from 'react'

import { businessStartingInfo as info } from '@/lib/business-starting-info'

function reportError(error: Error & { digest?: string }) {
  try {
    console.error('Global application error:', {
      message: error.message,
      digest: error.digest,
    })
    // Forward to the configured monitoring endpoint when present. Never send
    // form bodies, query strings, emails or tokens.
    const endpoint = process.env.NEXT_PUBLIC_ERROR_REPORTING_ENDPOINT
    if (endpoint && typeof navigator !== 'undefined') {
      const body = JSON.stringify({
        message: error.message,
        digest: error.digest,
        pathname: window.location.pathname,
        timestamp: new Date().toISOString(),
      })
      if (navigator.sendBeacon) {
        navigator.sendBeacon(endpoint, body)
      } else {
        void fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          keepalive: true,
        }).catch(() => {})
      }
    }
  } catch {
    // Reporting must never block rendering the fallback page.
  }
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    reportError(error)
  }, [error])

  const dir = typeof document !== 'undefined' ? document.documentElement.dir : 'ltr'
  const lang = typeof document !== 'undefined' ? document.documentElement.lang : 'en'
  const copy = lang.startsWith('ar')
    ? {
        lang: 'ar',
        title: 'حدث خطأ ما',
        description: 'حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.',
        retry: 'حاول مرة أخرى',
        home: 'العودة إلى الرئيسية',
      }
    : lang.startsWith('fr')
      ? {
          lang: 'fr',
          title: 'Une erreur est survenue',
          description: 'Une erreur inattendue est survenue. Veuillez réessayer.',
          retry: 'Réessayer',
          home: "Retour à l'accueil",
        }
      : {
          lang: 'en',
          title: 'Something went wrong',
          description: 'An unexpected error occurred. Please try again.',
          retry: 'Try again',
          home: 'Back to home',
        }

  return (
    <html lang={copy.lang} dir={dir || 'ltr'}>
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
          background: '#ffffff',
          color: '#0f172a',
          padding: '24px',
        }}
      >
        <main style={{ maxWidth: 520, textAlign: 'center' }}>
          <h1 style={{ fontSize: '1.75rem', margin: '0 0 12px' }}>
            {copy.title}
          </h1>
          <p style={{ lineHeight: 1.6, color: '#475569', margin: '0 0 24px' }}>
            {copy.description}
          </p>
          <div
            style={{
              display: 'flex',
              gap: 12,
              justifyContent: 'center',
              flexWrap: 'wrap',
            }}
          >
            <button
              type='button'
              onClick={() => reset()}
              style={{
                padding: '10px 20px',
                borderRadius: 9999,
                border: `1px solid ${info.branding.primaryColor}`,
                background: info.branding.primaryColor,
                color: '#0f172a',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {copy.retry}
            </button>
            <Link
              href='/'
              style={{
                padding: '10px 20px',
                borderRadius: 9999,
                border: '1px solid #cbd5e1',
                color: '#0f172a',
                textDecoration: 'none',
              }}
            >
              {copy.home}
            </Link>
          </div>
        </main>
      </body>
    </html>
  )
}
