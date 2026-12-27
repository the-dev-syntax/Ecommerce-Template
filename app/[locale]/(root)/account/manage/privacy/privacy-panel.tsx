'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  deleteOwnAccount,
  exportAccountData,
} from '@/lib/actions/privacy.actions'

export default function PrivacyPanel() {
  const t = useTranslations()
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  async function handleExport() {
    setExporting(true)
    setExportError('')
    try {
      const result = await exportAccountData()
      if (!result.success) {
        setExportError(result.message)
        return
      }
      const blob = new Blob([JSON.stringify(result.data, null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'essential-vital-account-data.json'
      link.click()
      URL.revokeObjectURL(url)
    } finally {
      setExporting(false)
    }
  }

  async function handleDelete() {
    setDeleting(true)
    setDeleteError('')
    try {
      const result = await deleteOwnAccount({ password, confirmation })
      if (!result.success) {
        setDeleteError(result.message)
        return
      }
      window.location.href = '/'
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className='space-y-6 max-w-2xl'>
      <Card>
        <CardHeader>
          <CardTitle>{t('Export your data')}</CardTitle>
        </CardHeader>
        <CardContent className='space-y-3'>
          <p className='text-sm text-muted-foreground'>
            {t('ExportDataDescription')}
          </p>
          {exportError && (
            <p className='text-sm text-destructive'>{exportError}</p>
          )}
          <Button
            type='button'
            variant='outline'
            disabled={exporting}
            onClick={handleExport}
          >
            {exporting ? t('Exporting') : t('Download my data')}
          </Button>
        </CardContent>
      </Card>

      <Card className='border-destructive/40'>
        <CardHeader>
          <CardTitle className='text-destructive'>
            {t('Delete your account')}
          </CardTitle>
        </CardHeader>
        <CardContent className='space-y-3'>
          <p className='text-sm text-muted-foreground'>
            {t('DeleteAccountDescription')}
          </p>
          <div className='space-y-2'>
            <Label htmlFor='delete-password'>{t('Password')}</Label>
            <Input
              id='delete-password'
              type='password'
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete='current-password'
            />
          </div>
          <div className='space-y-2'>
            <Label htmlFor='delete-confirmation'>
              {t('TypeDeleteToConfirm')}
            </Label>
            <Input
              id='delete-confirmation'
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              placeholder='DELETE'
            />
          </div>
          {deleteError && (
            <p className='text-sm text-destructive'>{deleteError}</p>
          )}
          <Button
            type='button'
            variant='destructive'
            disabled={deleting || confirmation.trim().toUpperCase() !== 'DELETE'}
            onClick={handleDelete}
          >
            {deleting ? t('Deleting') : t('Delete my account')}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
