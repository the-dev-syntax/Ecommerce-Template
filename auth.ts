import { logger } from '@/lib/logger'
import NextAuth from 'next-auth' // The main NextAuth library and a standard session type from Node_module
import CredentialsProvider from 'next-auth/providers/credentials' // Tool for email/password login from Node_module/nextAuth file
import { MongoDBAdapter } from '@auth/mongodb-adapter' // Tool to connect NextAuth to your DB from Node_module/@auth file
import authConfig from './auth.config'    // Partial auth config (used by middleware)
import { connectToDatabase } from './lib/db' //  mongoose connecting to DB
import { clientPromise } from './lib/db/client'  // Cached MongoClient promise for connection reuse
import User from './lib/db/models/user.model' 
import Google from 'next-auth/providers/google'
import { isValidObjectId } from 'mongoose'
import { UserSignInSchema } from './lib/validator'
import { UserRole } from './types'
import { limitSignInAttempts } from './lib/rate-limit'
import { normalizeEmail } from './lib/utils'
import { verifySecondFactor } from './lib/mfa'
import crypto from 'crypto'
import {
  checkTokenVersion,
  isSessionRevoked,
  revokeSession,
  SESSION_MAX_AGE_SECONDS,
} from './lib/session-revocation'
import {
  isSessionRevokedInDatabase,
  persistRevokedSession,
} from './lib/session-revocation-db'


export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  pages: {
    signIn: '/sign-in',
    newUser: '/sign-up',
    error: '/sign-in',
  },
  session: {
    strategy: 'jwt',
    maxAge: SESSION_MAX_AGE_SECONDS,
  },
  adapter: MongoDBAdapter(clientPromise),
  providers: [
    Google({
      // Do NOT auto-link a Google identity onto an existing same-email
      // account. With this enabled, an attacker who registers a victim's
      // email first (before it is verified) can take over the account when
      // the real owner later clicks "Continue with Google".
      allowDangerousEmailAccountLinking: false,
    }),
    CredentialsProvider({
      // id: "domain-login",
      // name: "Domain Account",
      credentials: {
        email: { type: 'email' },
        password: { type: 'password' },
        totp: { type: 'text' },
      },
      async authorize(credentials) {  
        const validatedFields = UserSignInSchema.safeParse(credentials);
        
        if (!validatedFields.success) {
          logger.error("Zod Validation Failed:", validatedFields.error.flatten().fieldErrors);
          return null;
        }
  
        await connectToDatabase()

        if (validatedFields.data == null) return null
          
        const { email, password } = validatedFields.data;
        const normalizedEmail = normalizeEmail(email)

        try {
          await limitSignInAttempts(normalizedEmail)
        } catch {
          return null
        }

          const user = await User.authenticate(normalizedEmail, password);

          if (!user) return null

          if (user.twoFactorEnabled) {
            const totp =
              typeof credentials?.totp === 'string' ? credentials.totp : ''
            const mfaUser = await User.findById(user.id)
              .select('+twoFactorSecret +twoFactorRecoveryCodes')
              .lean()
            if (!mfaUser) return null

            const verification = verifySecondFactor({
              encryptedSecret: mfaUser.twoFactorSecret,
              recoveryCodeHashes: mfaUser.twoFactorRecoveryCodes,
              token: totp,
            })
            if (!verification.valid) return null

            if (verification.usedRecoveryCodeHash) {
              // Recovery codes are single-use. Guard on the hash so a parallel
              // request cannot spend the same code twice.
              const consumed = await User.updateOne(
                {
                  _id: user.id,
                  twoFactorRecoveryCodes: verification.usedRecoveryCodeHash,
                },
                { $pull: { twoFactorRecoveryCodes: verification.usedRecoveryCodeHash } }
              )
              if (consumed.modifiedCount === 0) return null
            }
          }

        return user       
      },
    }),
  ],  
  callbacks: { 
     async jwt({ token, user }) {
      if (user?.id) {
        token = {
          ...token,
          ...user,
          sub: user.id,
          // Stable per-device id. Auth.js rotates `jti` on every encode, so
          // it cannot be used for a revocation denylist.
          sid: token.sid ?? crypto.randomUUID(),
          // Keep the original sign-in time; Auth.js re-issues the JWT on
          // every session read, so token.iat is not stable.
          authTime: Math.floor(Date.now() / 1000),
        }
      }

      const userId = token.sub as string | undefined
      if (!userId) return token

      // A revoked device/session stops working on its next read.
      if (await isSessionRevoked(token.sid)) return null

      // Redis may have been unavailable when the session was revoked, in which
      // case only the Node-side mirror was written. Check it too so a Redis
      // recovery cannot resurrect a signed-out device.
      try {
        if (await isSessionRevokedInDatabase(token.sid)) return null
      } catch (error) {
        logger.error(
          'Session revocation database check failed:',
          error instanceof Error ? error.message : 'Unknown error'
        )
      }

      try {
        await connectToDatabase()
        // The MongoDB adapter and the Mongoose model share the same `users`
        // collection, so an ObjectId is normally sufficient. Fall back to the
        // token email for legacy/OAuth ids that are not ObjectIds, and pin
        // `sub` to the Mongoose id so order/user actions can use it.
        const userQuery = isValidObjectId(userId)
          ? User.findById(userId)
          : User.findOne({ email: token.email ?? '' })
        const freshUser = await userQuery
          .select(
            'name email role emailVerified passwordChangedAt tokenVersion twoFactorEnabled'
          )
          .lean()

        // The account was deleted: returning null clears the session cookie.
        if (!freshUser) return null

        token.sub = String(freshUser._id)

        // Bump-on-write session revocation. A role change, password change or
        // reset increments tokenVersion, so every existing token for that
        // user stops working on its next read.
        const versionCheck = checkTokenVersion(
          token.tokenVersion,
          freshUser.tokenVersion
        )
        if (versionCheck === 'revoked') return null
        // Sessions issued before tokenVersion existed adopt the current value.
        if (versionCheck === 'adopt') token.tokenVersion = freshUser.tokenVersion ?? 0

        // A password change/reset invalidates tokens issued before it.
        // Tokens issued before this check existed have no `authTime`; they
        // must be rejected too, otherwise a stolen pre-deploy token would
        // survive a password reset.
        if (
          freshUser.passwordChangedAt &&
          (!token.authTime ||
            token.authTime * 1000 <
              new Date(freshUser.passwordChangedAt).getTime())
        ) {
          return null
        }

        token.role = freshUser.role as UserRole
        token.emailVerified = (freshUser.emailVerified ?? null) as Date | null
        token.name = freshUser.name ?? token.name
        token.email = freshUser.email ?? token.email
        token.twoFactorEnabled = Boolean(freshUser.twoFactorEnabled)
      } catch {
        // If the lookup fails, fail closed for privileged access.
        token.role = 'user'
        token.emailVerified = null
      }

      return token
    },
      async session({ session, token }) {
        return {
          ...session,
          user: {
            id: token.sub as string,
            role: (token.role as UserRole) ?? 'user',
            emailVerified: token.emailVerified as Date | null,
            image: token.picture ?? '',
            name: token.name ?? '',
            email: token.email ?? '',
            twoFactorEnabled: Boolean(token.twoFactorEnabled),
          },
        }
      },      
  },
  events: {
    async signOut(message) {
      if (!('token' in message)) return
      const sid = message.token?.sid
      const expiresAt = message.token?.exp
      await revokeSession(sid, expiresAt)

      // Mirror the revocation in MongoDB so it still applies during a Redis
      // outage (and after Redis recovers).
      try {
        await persistRevokedSession(sid, expiresAt)
      } catch (error) {
        logger.error(
          'Failed to persist the revoked session:',
          error instanceof Error ? error.message : 'Unknown error'
        )
      }
    },
  },
})
