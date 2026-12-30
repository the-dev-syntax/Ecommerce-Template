'use client'

import { useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { jobs, type jobHealth } from '@/lib/maintenance/status'

type Status = ReturnType<typeof jobHealth>[number]

export default function MaintenancePanel() {
  const t = useTranslations()
  const locale = useLocale()
  const [rows, setRows] = useState<Status[] | null>(null)
  const [unavailable, setUnavailable] = useState(false)

  useEffect(() => {
    let active: AbortController | undefined
    const refresh = async () => {
      if (document.hidden || active) return
      const controller = new AbortController()
      active = controller
      const timeout = setTimeout(() => controller.abort(), 12000)
      try {
        const response = await fetch('/api/admin/maintenance', {
          signal: controller.signal, cache: 'no-store',
        })
        if (!response.ok) throw new Error()
        const data: Status[] = await response.json()
        if (!Array.isArray(data) || !jobs.every(job => data.some(row => row.job === job))) {
          throw new Error()
        }
        if (active) {
          setRows(data)
          setUnavailable(false)
        }
      } catch {
        if (active) setUnavailable(true)
      } finally {
        clearTimeout(timeout)
        active = undefined
      }
    }
    void refresh()
    const interval = setInterval(refresh, 60000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
      active?.abort()
      active = undefined
    }
  }, [])

  const alerts = rows?.filter(row => row.alert) ?? []
  return (
    <section className="mb-5 rounded-md border bg-card p-4">
      <h2 className="font-semibold">{t('JobMonitor_title')}</h2>
      {unavailable ? (
        <p role="alert" className="text-destructive">{t('JobMonitor_unavailable')}</p>
      ) : !rows ? (
        <p role="status">{t('JobMonitor_checking')}</p>
      ) : (
        <>
          {alerts.length > 0 && (
            <p role="alert" className="my-2 font-semibold text-destructive">
              {t('JobMonitor_warning', { count: alerts.length })}
            </p>
          )}
          <ul className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {rows.map(row => (
              <li key={row.job} className="text-sm">
                <strong>{t('JobMonitor_' + row.job)}</strong>
                <div className={row.alert ? 'text-destructive' : ''}>
                  {t('JobMonitor_' + row.status)} {row.lastHttpStatus && row.status === 'failed' ? '(HTTP ' + row.lastHttpStatus + ')' : ''}
                </div>
                <div className="text-muted-foreground">
                  {t('JobMonitor_interval', { minutes: row.intervalMinutes })}<br />
                  {t('JobMonitor_success')} {row.lastSuccessAt ? new Date(row.lastSuccessAt).toLocaleString(locale) : '—'}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
