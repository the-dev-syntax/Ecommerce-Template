'use server'

import { sendContactMessageEmail } from '@/emails'
import { ContactMessageSchema } from '@/lib/validator'
import { limitContactMessagesByIP } from '@/lib/rate-limit'
import { logger } from '@/lib/logger'
import { actionMessage } from '../action-message'

export async function submitContactMessage(input: {
  name: string
  email: string
  subject: string
  message: string
  website?: string
}) {
  try {
    // Honeypot: silently succeed for bots so they get no feedback.
    if (input.website && input.website.trim().length > 0) {
      return { success: true, message: await actionMessage('action_MessageSent') }
    }

    await limitContactMessagesByIP()
    const parsed = ContactMessageSchema.parse(input)
    await sendContactMessageEmail({
      name: parsed.name,
      email: parsed.email,
      subject: parsed.subject,
      message: parsed.message,
    })
    return {
      success: true,
      message: await actionMessage('Your message has been sent, we will reply soon'),
    }
  } catch (error) {
    logger.error('Contact message submission failed', error)
    const message =
      error instanceof Error && error.message.startsWith('Too many messages')
        ? error.message
        : error instanceof Error && /must be|is too long|is invalid|required/i.test(error.message)
          ? error.message
          : 'Unable to send your message. Please try again.'
    return { success: false, message }
  }
}
