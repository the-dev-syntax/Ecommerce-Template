import { getTranslations } from 'next-intl/server'

import { getAuditLogs } from '@/lib/actions/audit.actions'
import { Card, CardContent } from '@/components/ui/card'

export const dynamic = 'force-dynamic'

export default async function AuditLogPage(props: {
  searchParams: Promise<{ page?: string }>
}) {
  const t = await getTranslations()
  const { page } = await props.searchParams
  const result = await getAuditLogs({ page: Number(page) || 1 })

  return (
    <main className='max-w-6xl mx-auto p-4 space-y-4'>
      <h1 className='h1-bold'>{t('Audit Log')}</h1>
      <p className='text-sm text-muted-foreground'>
        {t('AuditLogDescription')}
      </p>
      <Card>
        <CardContent className='p-0 overflow-x-auto'>
          <table className='w-full text-sm'>
            <thead className='border-b bg-muted/40 text-left'>
              <tr>
                <th className='p-3'>{t('Date')}</th>
                <th className='p-3'>{t('Actor')}</th>
                <th className='p-3'>{t('Action')}</th>
                <th className='p-3'>{t('Entity')}</th>
                <th className='p-3'>{t('Details')}</th>
              </tr>
            </thead>
            <tbody>
              {result.data.length === 0 && (
                <tr>
                  <td className='p-4 text-muted-foreground' colSpan={5}>
                    {t('No audit records yet')}
                  </td>
                </tr>
              )}
              {result.data.map((log) => (
                <tr key={String(log._id)} className='border-b align-top'>
                  <td className='p-3 whitespace-nowrap'>
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className='p-3'>{log.actorEmail || log.actorId}</td>
                  <td className='p-3 font-mono text-xs'>{log.action}</td>
                  <td className='p-3 font-mono text-xs'>
                    {log.entityType}
                    {log.entityId ? `:${log.entityId}` : ''}
                  </td>
                  <td className='p-3 max-w-md'>
                    <pre className='whitespace-pre-wrap break-words text-xs text-muted-foreground'>
                      {JSON.stringify(
                        {
                          before: log.before,
                          after: log.after,
                          metadata: log.metadata,
                        },
                        null,
                        2
                      )}
                    </pre>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </main>
  )
}
