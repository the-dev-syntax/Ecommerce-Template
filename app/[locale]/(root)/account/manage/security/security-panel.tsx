'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Link } from '@/i18n/routing'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  disableTwoFactor,
  enableTwoFactor,
  startTwoFactorSetup,
} from '@/lib/actions/security.actions'

type SetupState = {
  qrDataUrl: string
  manualKey: string
}

export default function SecurityPanel({
  enabled,
  remainingRecoveryCodes,
}: {
  enabled: boolean
  remainingRecoveryCodes: number
}) {
  const t = useTranslations()
  const [setup, setSetup] = useState<SetupState | null>(null)
  const [code, setCode] = useState('')
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null)
  const [password, setPassword] = useState('')
  const [disableCode, setDisableCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function beginSetup() {
    setBusy(true)
    setError('')
    try {
      const result = await startTwoFactorSetup()
      if (!result.success) {
        setError(result.message)
        return
      }
      setSetup({ qrDataUrl: result.qrDataUrl, manualKey: result.manualKey })
    } finally {
      setBusy(false)
    }
  }

  async function confirmSetup() {
    setBusy(true)
    setError('')
    try {
      const result = await enableTwoFactor(code)
      if (!result.success) {
        setError(result.message)
        return
      }
      setRecoveryCodes(result.recoveryCodes)
      setSetup(null)
    } finally {
      setBusy(false)
    }
  }

  async function confirmDisable() {
    setBusy(true)
    setError('')
    try {
      const result = await disableTwoFactor({
        password,
        code: disableCode,
      })
      if (!result.success) {
        setError(result.message)
        return
      }
      window.location.href = '/sign-in'
    } finally {
      setBusy(false)
    }
  }

  function copyRecoveryCodes() {
    if (!recoveryCodes) return
    void navigator.clipboard?.writeText(recoveryCodes.join('\n'))
  }

  function downloadRecoveryCodes() {
    if (!recoveryCodes) return
    const blob = new Blob([recoveryCodes.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'essential-vital-recovery-codes.txt'
    link.click()
    URL.revokeObjectURL(url)
  }

  if (recoveryCodes) {
    return (
      <Card className='max-w-2xl'>
        <CardHeader>
          <CardTitle>{t('TwoFactorEnabled')}</CardTitle>
        </CardHeader>
        <CardContent className='space-y-4'>
          <p className='text-sm text-muted-foreground'>
            {t('SaveRecoveryCodesNotice')}
          </p>
          <ul className='grid grid-cols-2 gap-2 rounded-md border p-4 font-mono text-sm'>
            {recoveryCodes.map((recoveryCode) => (
              <li key={recoveryCode}>{recoveryCode}</li>
            ))}
          </ul>
          <div className='flex flex-wrap gap-2'>
            <Button type='button' variant='outline' onClick={copyRecoveryCodes}>
              {t('Copy')}
            </Button>
            <Button
              type='button'
              variant='outline'
              onClick={downloadRecoveryCodes}
            >
              {t('Download')}
            </Button>
            <Button asChild>
              <Link href='/sign-in'>{t('SignInAgain')}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (enabled) {
    return (
      <Card className='max-w-2xl'>
        <CardHeader>
          <CardTitle>{t('TwoFactorAuthentication')}</CardTitle>
        </CardHeader>
        <CardContent className='space-y-4'>
          <p className='text-sm text-green-700'>{t('TwoFactorEnabled')}</p>
          <p className='text-sm text-muted-foreground'>
            {t('RecoveryCodesRemaining', { count: remainingRecoveryCodes })}
          </p>
          <div className='space-y-3 border-t pt-4'>
            <h3 className='font-semibold'>{t('DisableTwoFactor')}</h3>
            <div className='space-y-2'>
              <Label htmlFor='mfa-password'>{t('Password')}</Label>
              <Input
                id='mfa-password'
                type='password'
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete='current-password'
              />
            </div>
            <div className='space-y-2'>
              <Label htmlFor='mfa-disable-code'>
                {t('AuthenticationCode')}
              </Label>
              <Input
                id='mfa-disable-code'
                value={disableCode}
                onChange={(event) => setDisableCode(event.target.value)}
                autoComplete='one-time-code'
              />
            </div>
            {error && <p className='text-sm text-destructive'>{error}</p>}
            <Button
              type='button'
              variant='destructive'
              disabled={busy || !password || !disableCode}
              onClick={confirmDisable}
            >
              {t('DisableTwoFactor')}
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className='max-w-2xl'>
      <CardHeader>
        <CardTitle>{t('TwoFactorAuthentication')}</CardTitle>
      </CardHeader>
      <CardContent className='space-y-4'>
        {!setup ? (
          <>
            <p className='text-sm text-muted-foreground'>
              {t('TwoFactorSetupDescription')}
            </p>
            {error && <p className='text-sm text-destructive'>{error}</p>}
            <Button type='button' disabled={busy} onClick={beginSetup}>
              {t('SetUpTwoFactor')}
            </Button>
          </>
        ) : (
          <>
            <p className='text-sm text-muted-foreground'>
              {t('ScanQrOrEnterKey')}
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={setup.qrDataUrl}
              alt={t('TwoFactorQrCode')}
              width={220}
              height={220}
              className='rounded-md border bg-white p-2'
            />
            <div className='space-y-1'>
              <Label>{t('ManualSetupKey')}</Label>
              <code className='block break-all rounded-md border bg-muted p-2 text-sm'>
                {setup.manualKey}
              </code>
            </div>
            <div className='space-y-2'>
              <Label htmlFor='mfa-setup-code'>{t('AuthenticationCode')}</Label>
              <Input
                id='mfa-setup-code'
                value={code}
                onChange={(event) => setCode(event.target.value)}
                inputMode='numeric'
                autoComplete='one-time-code'
                placeholder='123456'
              />
            </div>
            {error && <p className='text-sm text-destructive'>{error}</p>}
            <Button
              type='button'
              disabled={busy || code.trim().length < 6}
              onClick={confirmSetup}
            >
              {t('VerifyAndEnable')}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  )
}
