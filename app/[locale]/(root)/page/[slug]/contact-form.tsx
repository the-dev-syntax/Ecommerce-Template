'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { submitContactMessage } from '@/lib/actions/contact.actions'

export default function ContactForm() {
  const t = useTranslations()
  const [form, setForm] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
    website: '',
  })
  const [status, setStatus] = useState<{ success: boolean; message: string } | null>(
    null
  )
  const [pending, setPending] = useState(false)

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setStatus(null)
    try {
      const result = await submitContactMessage(form)
      setStatus({
        success: result.success,
        message: result.success
          ? t('Your message has been sent, we will reply soon')
          : t('Unable to send your message, please try again'),
      })
      if (result.success) {
        setForm({ name: '', email: '', subject: '', message: '', website: '' })
      }
    } finally {
      setPending(false)
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className='mx-auto mt-8 max-w-2xl space-y-4 rounded-lg border p-6'
    >
      <h2 className='text-xl font-semibold'>{t('Send us a message')}</h2>
      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='space-y-2'>
          <Label htmlFor='contact-name'>{t('Name')}</Label>
          <Input
            id='contact-name'
            required
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
          />
        </div>
        <div className='space-y-2'>
          <Label htmlFor='contact-email'>{t('Email')}</Label>
          <Input
            id='contact-email'
            type='email'
            required
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
          />
        </div>
      </div>
      <div className='space-y-2'>
        <Label htmlFor='contact-subject'>{t('Subject')}</Label>
        <Input
          id='contact-subject'
          required
          value={form.subject}
          onChange={(event) => setForm({ ...form, subject: event.target.value })}
        />
      </div>
      <div className='space-y-2'>
        <Label htmlFor='contact-message'>{t('Message')}</Label>
        <Textarea
          id='contact-message'
          required
          minLength={10}
          rows={5}
          value={form.message}
          onChange={(event) => setForm({ ...form, message: event.target.value })}
        />
      </div>
      {/* Honeypot field, hidden from users and assistive technology */}
      <div className='hidden' aria-hidden='true'>
        <Label htmlFor='contact-website'>Website</Label>
        <Input
          id='contact-website'
          tabIndex={-1}
          autoComplete='off'
          value={form.website}
          onChange={(event) => setForm({ ...form, website: event.target.value })}
        />
      </div>
      {status && (
        <p
          role='status'
          className={
            status.success ? 'text-sm text-green-700' : 'text-sm text-destructive'
          }
        >
          {status.message}
        </p>
      )}
      <Button type='submit' disabled={pending}>
        {pending ? t('Submitting') : t('Send message')}
      </Button>
    </form>
  )
}
