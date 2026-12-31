import { logger } from '@/lib/logger'
import { Resend } from 'resend'
import PurchaseReceiptEmail from './purchase-receipt'
import { OrderWithUser } from '@/lib/db/models/order.model'
import { SENDER_EMAIL, SENDER_NAME } from '@/lib/constants'
import { getSetting } from '@/lib/actions/setting.actions'
import { fillEmailTemplate } from '@/lib/email-templates'
import { getSiteUrl } from '@/lib/env'
import AskReviewOrderItemsEmail from './ask-review-order-items'
import VerificationEmail from './verification-email'
import PasswordResetEmail, { PasswordResetEmailProps } from './password-reset-email'
import OrderUpdateEmail from './order-update-email'
import ContactMessageEmail from './contact-message-email'
import { VerificationPropsType } from '@/types'
import { withEmailRetry } from '@/lib/email-retry'
import {
  assertBetaEmailRecipient,
  assertBetaSenderSettings,
  validateBetaResendKey,
} from '@/lib/beta-guard'
import { isBetaDeployment } from '@/lib/deployment-profile'

const isBeta = isBetaDeployment()
const resend = isBeta
  ? new Resend(validateBetaResendKey(process.env))
  : new Resend(process.env.RESEND_API_KEY as string)

type EmailPayload = Parameters<typeof resend.emails.send>[0]

async function sendEmail(payload: EmailPayload) {
  if (isBeta) assertBetaEmailRecipient(payload.to)
  try {
    const { result, attempts } = await withEmailRetry(
      () => resend.emails.send(payload),
      {
        attempts: 3,
        baseDelayMs: 300,
        onRetry: (attempt) => {
          logger.warn('Retrying transactional email delivery', {
            attempt,
            subject: 'subject' in payload ? payload.subject : undefined,
          })
        },
      }
    )
    return { ...result, attempts }
  } catch (error) {
    logger.error('Transactional email delivery failed after retries', error)
    throw error
  }
}

async function getSender() {
  const { email, emailTemplates, site, brand } = await getSetting()
  const siteUrl = getSiteUrl()
  const senderEmail = email.senderEmail || SENDER_EMAIL
  if (isBeta) assertBetaSenderSettings(senderEmail, email.replyTo)
  return {
    from: `${email.senderName || SENDER_NAME} <${senderEmail}>`,
    replyTo: email.replyTo || undefined,
    templates: emailTemplates,
    siteName: site.name,
    siteEmail: site.email,
    siteUrl,
    logoUrl: new URL(brand.emailLogo || site.logo, siteUrl).toString(),
  }
}

export const sendPurchaseReceipt = async ({ order }: { order: OrderWithUser }) => {
  const sender = await getSender()
  await sendEmail({
    from: sender.from,
    replyTo: sender.replyTo,
    to: order.user.email,
    subject: fillEmailTemplate(sender.templates.receipt.subject, {
      orderNumber: order._id,
      siteName: sender.siteName,
    }),
    react: (
      <PurchaseReceiptEmail
        order={order}
        content={sender.templates.receipt}
      />
    ),
  })
}

export const sendAskReviewOrderItems = async ({ order }: { order: OrderWithUser }) => {
  const oneDayFromNow = new Date(Date.now() + 1000 * 60 * 60 * 24).toISOString()
  const sender = await getSender()

  await sendEmail({
    from: sender.from,
    replyTo: sender.replyTo,
    to: order.user.email,
    subject: fillEmailTemplate(sender.templates.review.subject, {
      orderNumber: order._id,
      siteName: sender.siteName,
    }),
    react: (
      <AskReviewOrderItemsEmail
        order={order}
        content={sender.templates.review}
      />
    ),
    scheduledAt: oneDayFromNow,
  })
}

export const sendPasswordResetEmail = async (props: PasswordResetEmailProps) => {
  const sender = await getSender()
  await sendEmail({
    from: sender.from,
    replyTo: sender.replyTo,
    to: props.email,
    subject: fillEmailTemplate(sender.templates.reset.subject, {
      name: props.name,
      siteName: sender.siteName,
    }),
    react: <PasswordResetEmail {...props} content={sender.templates.reset} />,
  })
}

export const sendOrderShippedEmail = async ({
  order,
}: {
  order: OrderWithUser
}) => {
  const sender = await getSender()
  await sendEmail({
    from: sender.from,
    replyTo: sender.replyTo,
    to: order.user.email,
    subject: `Your order ${order._id} has shipped`,
    react: (
      <OrderUpdateEmail
        siteName={sender.siteName}
        siteUrl={sender.siteUrl}
        logoUrl={sender.logoUrl}
        orderId={String(order._id)}
        heading='Your order has shipped'
        message='Your order is on its way. Use the tracking number below to follow it.'
        trackingNumber={order.shipment?.trackingNumber}
        trackingUrl={order.shipment?.trackingUrl}
      />
    ),
  })
}

export const sendReturnConfirmationEmail = async ({
  order,
  refundAmount,
}: {
  order: OrderWithUser
  refundAmount: number
}) => {
  const sender = await getSender()
  await sendEmail({
    from: sender.from,
    replyTo: sender.replyTo,
    to: order.user.email,
    subject: `Refund processed for order ${order._id}`,
    react: (
      <OrderUpdateEmail
        siteName={sender.siteName}
        siteUrl={sender.siteUrl}
        logoUrl={sender.logoUrl}
        orderId={String(order._id)}
        heading='Refund processed'
        message='We have processed a refund for your order. The amount is shown below.'
        amount={`${refundAmount.toFixed(2)} ${order.currency}`}
      />
    ),
  })
}

export const sendPaymentRecoveryEmail = async ({
  order,
  amount,
  outcome,
}: {
  order: OrderWithUser
  amount: number
  outcome: 'refund_pending' | 'refunded' | 'manual_review'
}) => {
  const sender = await getSender()
  const refunded = outcome === 'refunded'
  const pending = outcome === 'refund_pending'
  await sendEmail({
    from: sender.from,
    replyTo: sender.replyTo,
    to: order.user.email,
    subject: refunded
      ? `Refund issued for order ${order._id}`
      : pending
        ? `Refund in progress for order ${order._id}`
        : `Refund review needed for order ${order._id}`,
    react: (
      <OrderUpdateEmail
        siteName={sender.siteName}
        siteUrl={sender.siteUrl}
        logoUrl={sender.logoUrl}
        orderId={String(order._id)}
        heading={
          refunded
            ? 'Your payment was refunded'
            : pending
              ? 'Your refund is in progress'
              : 'Refund requires review'
        }
        message={
          refunded
            ? 'We could not fulfill your order because an item was no longer available. A refund has been issued to the original payment method.'
            : pending
              ? 'We could not fulfill your order because an item was no longer available. A refund has been started to the original payment method.'
              : 'We could not fulfill your order because an item was no longer available. Your payment is recorded, but the refund needs manual review. Our team will contact you.'
        }
        amount={`${amount.toFixed(2)} ${order.currency}`}
        amountLabel={refunded ? 'Refund amount' : 'Captured amount'}
      />
    ),
  })
}

export const sendContactMessageEmail = async (props: {
  name: string
  email: string
  subject: string
  message: string
}) => {
  const sender = await getSender()
  await sendEmail({
    from: sender.from,
    to: sender.replyTo || sender.siteEmail || SENDER_EMAIL,
    replyTo: props.email,
    subject: `[${sender.siteName}] ${props.subject}`,
    react: (
      <ContactMessageEmail
        siteName={sender.siteName}
        name={props.name}
        email={props.email}
        subject={props.subject}
        message={props.message}
      />
    ),
  })
}

export const sendVerificationEmail = async ( props: VerificationPropsType ) => {  const { name, email, token, update } = props
  try {
    const sender = await getSender()
    await sendEmail({
      from: sender.from,
      replyTo: sender.replyTo,
      to: email,
      subject: fillEmailTemplate(sender.templates.verification.subject, {
        token,
        name: name || 'User',
        siteName: sender.siteName,
      }),
      react: (
        <VerificationEmail
          email={email}
          token={token}
          name={name || 'User'}
          update={update}
          content={sender.templates.verification}
        />
      ),
    })
  } catch (error) {
    logger.error('Verification email failed', error)
    throw error
  }
}

