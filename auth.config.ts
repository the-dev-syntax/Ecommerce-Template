import type { NextAuthConfig } from 'next-auth'
import { UserRole } from './types';
import { isSessionRevoked } from './lib/session-revocation'


// Notice this is only an object, not a full Auth.js instance, will provide them in auth.ts"the real implementation of auth"
export default {
  providers: [],
  callbacks: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    authorized({ request, auth }: any) {
      const protectedPaths = [
        /\/checkout(\/.*)?/,
        /\/account(\/.*)?/,
        /\/admin(\/.*)?/,
      ]
        const { pathname } = request.nextUrl
        if (protectedPaths.some((p) => p.test(pathname))) return !!auth
        return true
    },
    async jwt({ token }) {
        // Middleware runs on the Edge, so it cannot read MongoDB. Check the
        // Redis denylist here so a revoked device is stopped before the page.
        if (await isSessionRevoked(token.sid)) return null
        return token
    },
    async session({ session, token }) { // user  only strategy DB  
        session  = {
            ...session,         
            user : {            
              id: token.sub as string,
              role: token.role as UserRole,
              emailVerified: token.emailVerified as Date | null,
              image: token.picture ?? "",
              name: token.name ?? "",
              email: token.email ?? "",
              twoFactorEnabled: Boolean(token.twoFactorEnabled),
            }
          }        
        return session;
    },
  },
} satisfies NextAuthConfig
