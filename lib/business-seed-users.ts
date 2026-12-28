import fs from 'node:fs'
import path from 'node:path'

/**
 * Initial production seed accounts are intentionally not stored in git.
 *
 * Put the accounts in `.secrets/seed-users.json` (already gitignored) with
 * this shape:
 *
 *   [
 *     {
 *       "name": "admin",
 *       "email": "admin@example.com",
 *       "password": "$2b$12$...", // bcrypt hash or plaintext
 *       "role": "admin",
 *       "phone": "+9665XXXXXXXX"
 *     }
 *   ]
 *
 * `real-production-data.ts` hashes plaintext passwords before seeding. After
 * seeding, delete `.secrets/seed-users.json` and never commit it.
 */
export type BusinessSeedUser = {
  name: string
  email: string
  password: string
  role: 'admin' | 'user'
  phone: string
}

const SEED_USERS_FILE = path.join(process.cwd(), '.secrets', 'seed-users.json')

export function getBusinessSeedUsers(): BusinessSeedUser[] {
  if (!fs.existsSync(SEED_USERS_FILE)) return []

  const parsed: unknown = JSON.parse(fs.readFileSync(SEED_USERS_FILE, 'utf8'))
  if (!Array.isArray(parsed)) {
    throw new Error('.secrets/seed-users.json must contain an array of users')
  }

  return parsed.map((entry, index) => {
    const user = entry as Partial<BusinessSeedUser>
    if (
      !user ||
      typeof user.name !== 'string' ||
      typeof user.email !== 'string' ||
      typeof user.password !== 'string' ||
      typeof user.phone !== 'string' ||
      (user.role !== 'admin' && user.role !== 'user')
    ) {
      throw new Error(
        `.secrets/seed-users.json entry ${index} is invalid; expected name, email, password, role (admin|user) and phone`
      )
    }
    return {
      name: user.name,
      email: user.email,
      password: user.password,
      role: user.role,
      phone: user.phone,
    }
  })
}

export default getBusinessSeedUsers
