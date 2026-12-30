'use server'
import { logger } from '@/lib/logger'

import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import mongoose from 'mongoose'

import { auth } from '@/auth'
import { connectToDatabase } from '@/lib/db'
import User from '@/lib/db/models/user.model'
import Order from '@/lib/db/models/order.model'
import Invoice from '@/lib/db/models/invoice.model'
import Review from '@/lib/db/models/review.model'
import { logAdminAudit } from '@/lib/audit'
import { limitAuthActionsByIP } from '@/lib/rate-limit'
import { actionMessage } from '../action-message'

/** Customer-facing portability export (JSON-serializable). */
export async function exportAccountData() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return { success: false as const, message: await actionMessage('action_AuthRequired') }
    }
    await connectToDatabase()

    const user = await User.findById(session.user.id)
      .select(
        'name email emailVerified phone phoneVerified addresses termsAcceptedAt termsVersion createdAt'
      )
      .lean()
    if (!user) {
      return { success: false as const, message: await actionMessage('action_UserNotFound') }
    }

    const orders = await Order.find({ user: session.user.id })
      .sort({ createdAt: -1 })
      .lean()
    const orderIds = orders.map((order) => String(order._id))
    const [invoices, reviews] = await Promise.all([
      Invoice.find({ orderId: { $in: orderIds } }).lean(),
      Review.find({ user: session.user.id }).lean(),
    ])

    const payload = {
      exportedAt: new Date().toISOString(),
      account: {
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        phone: user.phone ?? null,
        phoneVerified: Boolean(user.phoneVerified),
        addresses: user.addresses ?? [],
        termsAcceptedAt: user.termsAcceptedAt ?? null,
        termsVersion: user.termsVersion ?? null,
        createdAt: user.createdAt,
      },
      orders,
      invoices,
      reviews,
    }

    return {
      success: true as const,
      data: JSON.parse(JSON.stringify(payload)) as Record<string, unknown>,
    }
  } catch (error) {
    logger.error(
      'Account export failed:',
      error instanceof Error ? error.name : 'Unknown error'
    )
    return {
      success: false as const,
      message: await actionMessage('action_ExportFailed'),
    }
  }
}

/**
 * Self-service account closure. Anonymizes the profile and removes sign-in
 * methods immediately. Order and invoice records are kept (anonymized user
 * reference, statutory tax retention) as documented in DATA-RETENTION.md.
 */
export async function deleteOwnAccount(input: {
  password?: string
  confirmation: string
}) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return { success: false as const, message: await actionMessage('action_AuthRequired') }
    }
    await limitAuthActionsByIP()

    if ((input.confirmation ?? '').trim().toUpperCase() !== 'DELETE') {
      return {
        success: false as const,
        message: await actionMessage('action_TypeDeleteConfirm'),
      }
    }

    await connectToDatabase()
    const user = await User.findById(session.user.id).select('+password')
    if (!user) {
      return { success: false as const, message: await actionMessage('action_UserNotFound') }
    }
    if (user.role === 'admin') {
      return {
        success: false as const,
        message:
          await actionMessage('action_AdminSelfDelete'),
      }
    }
    if (user.password) {
      const matches = await bcrypt.compare(
        input.password ?? '',
        user.password
      )
      if (!matches) {
        return {
          success: false as const,
          message: await actionMessage('Current password is incorrect'),
        }
      }
    }

    // An unknown random password hash guarantees password sign-in cannot
    // succeed even if a later bug clears the accountDeletedAt flag.
    const randomPassword = await bcrypt.hash(crypto.randomUUID(), 12)
    const anonymizedEmail = `deleted+${String(user._id)}@deleted.invalid`

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          name: 'Deleted User',
          email: anonymizedEmail,
          password: randomPassword,
          role: 'user',
          emailVerified: null,
          phone: null,
          phoneVerified: false,
          phoneVerifiedAt: null,
          verifiedPhones: [],
          addresses: [],
          browsingHistory: [],
          failedOtpAttempts: 0,
          termsAcceptedAt: null,
          termsVersion: null,
          accountDeletedAt: new Date(),
        },
        $unset: {
          pendingEmail: 1,
          pendingEmailToken: 1,
          pendingEmailExpires: 1,
          verificationToken: 1,
          verificationTokenExpires: 1,
          passwordResetToken: 1,
          passwordResetExpires: 1,
          phoneOtpId: 1,
          phoneOtpPhone: 1,
          phoneOtpExpires: 1,
          twoFactorSecret: 1,
          twoFactorPendingSecret: 1,
          twoFactorRecoveryCodes: 1,
        },
        $inc: { tokenVersion: 1 },
      }
    )

    // Remove OAuth links/sessions so "Sign in with Google" cannot re-enter the
    // anonymized account. Adapter collections use ObjectId userId values.
    try {
      const db = mongoose.connection.db
      if (db) {
        await Promise.all([
          db
            .collection('accounts')
            .deleteMany({ userId: new mongoose.Types.ObjectId(String(user._id)) }),
          db
            .collection('sessions')
            .deleteMany({ userId: new mongoose.Types.ObjectId(String(user._id)) }),
        ])
      }
    } catch (error) {
      logger.error(
        'Account closure could not remove OAuth links:',
        error instanceof Error ? error.name : 'Unknown error'
      )
    }

    await logAdminAudit({
      actor: { id: String(user._id), email: '' },
      action: 'account.delete',
      entityType: 'User',
      entityId: String(user._id),
      before: { hadPassword: Boolean(user.password) },
      after: { anonymized: true },
    })

    return { success: true as const }
  } catch (error) {
    logger.error(
      'Account deletion failed:',
      error instanceof Error ? error.name : 'Unknown error'
    )
    return {
      success: false as const,
      message: await actionMessage('action_DeleteAccountFailed'),
    }
  }
}
