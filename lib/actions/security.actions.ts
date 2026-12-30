'use server'
import { logger } from '@/lib/logger'

import bcrypt from 'bcryptjs'
import QRCode from 'qrcode'
import { revalidatePath } from 'next/cache'

import { auth } from '@/auth'
import { connectToDatabase } from '@/lib/db'
import User from '@/lib/db/models/user.model'
import {
  buildOtpAuthUri,
  decryptMfaSecret,
  encryptMfaSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  hashRecoveryCode,
  verifySecondFactor,
  verifyTotp,
} from '@/lib/mfa'
import { limitAuthActionsByIP } from '@/lib/rate-limit'
import { logAdminAudit } from '@/lib/audit'
import { actionMessage } from '../action-message'

export async function startTwoFactorSetup() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return { success: false as const, message: await actionMessage('action_AuthRequired') }
    }
    await limitAuthActionsByIP()
    await connectToDatabase()

    const user = await User.findById(session.user.id).select(
      'email twoFactorEnabled'
    )
    if (!user) return { success: false as const, message: await actionMessage('action_UserNotFound') }
    if (user.twoFactorEnabled) {
      return {
        success: false as const,
        message: await actionMessage('action_2FAAlreadyEnabled'),
      }
    }

    const secret = generateTotpSecret()
    const encrypted = encryptMfaSecret(secret)
    await User.updateOne(
      { _id: user._id },
      { $set: { twoFactorPendingSecret: encrypted } }
    )

    const otpauth = buildOtpAuthUri({ secret, email: user.email })
    const qrDataUrl = await QRCode.toDataURL(otpauth, { margin: 1, width: 220 })

    return {
      success: true as const,
      qrDataUrl,
      manualKey: secret,
    }
  } catch (error) {
    logger.error(
      'Failed to start two-factor setup:',
      error instanceof Error ? error.name : 'Unknown error'
    )
    return {
      success: false as const,
      message: await actionMessage('action_Start2FAFailed'),
    }
  }
}

export async function enableTwoFactor(code: string) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return { success: false as const, message: await actionMessage('action_AuthRequired') }
    }
    await limitAuthActionsByIP()
    await connectToDatabase()

    const user = await User.findById(session.user.id).select(
      '+twoFactorPendingSecret twoFactorEnabled'
    )
    if (!user) return { success: false as const, message: await actionMessage('action_UserNotFound') }

    const pending = user.twoFactorPendingSecret
    const secret = pending ? decryptMfaSecret(pending) : null
    if (!secret || !verifyTotp(secret, code ?? '')) {
      return {
        success: false as const,
        message: await actionMessage('action_InvalidAuthCodeClock'),
      }
    }

    const recoveryCodes = generateRecoveryCodes(8)
    const recoveryCodeHashes = recoveryCodes.map(hashRecoveryCode)

    // Bump tokenVersion so every existing session must sign in again with the
    // new second factor. The JWT (and middleware) then carry the true state.
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          twoFactorEnabled: true,
          twoFactorSecret: pending,
          twoFactorRecoveryCodes: recoveryCodeHashes,
        },
        $unset: { twoFactorPendingSecret: 1 },
        $inc: { tokenVersion: 1 },
      }
    )

    await logAdminAudit({
      actor: { id: String(user._id), email: session.user.email },
      action: 'security.mfa_enable',
      entityType: 'User',
      entityId: String(user._id),
    })

    revalidatePath('/admin')
    return { success: true as const, recoveryCodes }
  } catch (error) {
    logger.error(
      'Failed to enable two-factor authentication:',
      error instanceof Error ? error.name : 'Unknown error'
    )
    return {
      success: false as const,
      message: await actionMessage('action_Enable2FAFailed'),
    }
  }
}

export async function disableTwoFactor(input: {
  password: string
  code: string
}) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return { success: false as const, message: await actionMessage('action_AuthRequired') }
    }
    await limitAuthActionsByIP()
    await connectToDatabase()

    const user = await User.findById(session.user.id).select(
      '+password +twoFactorSecret +twoFactorRecoveryCodes twoFactorEnabled'
    )
    if (!user) return { success: false as const, message: await actionMessage('action_UserNotFound') }
    if (!user.twoFactorEnabled) {
      return {
        success: false as const,
        message: await actionMessage('action_2FANotEnabled'),
      }
    }
    if (!user.password) {
      return {
        success: false as const,
        message: await actionMessage('action_PasswordConfirmationRequired'),
      }
    }

    const passwordMatches = await bcrypt.compare(
      input.password ?? '',
      user.password
    )
    if (!passwordMatches) {
      return { success: false as const, message: await actionMessage('Current password is incorrect') }
    }

    const verification = verifySecondFactor({
      encryptedSecret: user.twoFactorSecret,
      recoveryCodeHashes: user.twoFactorRecoveryCodes,
      token: input.code ?? '',
    })
    if (!verification.valid) {
      return {
        success: false as const,
        message: await actionMessage('action_InvalidAuthCode'),
      }
    }

    await User.updateOne(
      { _id: user._id },
      {
        $set: { twoFactorEnabled: false },
        $unset: {
          twoFactorSecret: 1,
          twoFactorPendingSecret: 1,
          twoFactorRecoveryCodes: 1,
        },
        $inc: { tokenVersion: 1 },
      }
    )

    await logAdminAudit({
      actor: { id: String(user._id), email: session.user.email },
      action: 'security.mfa_disable',
      entityType: 'User',
      entityId: String(user._id),
    })

    revalidatePath('/admin')
    return { success: true as const }
  } catch (error) {
    logger.error(
      'Failed to disable two-factor authentication:',
      error instanceof Error ? error.name : 'Unknown error'
    )
    return {
      success: false as const,
      message: await actionMessage('action_Disable2FAFailed'),
    }
  }
}
