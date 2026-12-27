import 'server-only'
import type { UserRole } from '@/types'

import { isAdminRole, isVerifiedUser } from './access-shared'

export { isAdminOrOwner, isVerifiedUser, isEmailVerified } from './access-shared'

export const requireAdmin = (
  session: {
    user?: {
      role?: UserRole | string | null
      twoFactorEnabled?: boolean
    } | null
  } | null
): void => {
  if (!session || !isAdminRole(session.user?.role))
    throw new Error('Admin permission required')
  if (session.user?.twoFactorEnabled !== true)
    throw new Error('Two-factor authentication is required for admin actions')
}

export const requireVerifiedUser = (
  session: { user?: { id?: string; emailVerified?: unknown } | null } | null
): void => {
  if (!session?.user?.id) throw new Error('Authentication required')
  if (!isVerifiedUser(session)) throw new Error('Email verification required')
}
