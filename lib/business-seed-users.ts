/**
 * Initial production seed accounts.
 *
 * Kept separate from `business-starting-info.ts` so password hashes are never
 * bundled into client code that imports storefront personalization.
 *
 * `password` accepts either a bcrypt hash or a plaintext password;
 * `real-production-data.ts` hashes plaintext values before seeding. Keep this
 * file private because it contains the initial account credentials.
 */
export const businessSeedUsers = [
  {
    name: 'admin',
    email: 'almohamady7200@gmail.com',
    password: '$2b$12$JxW2121LKB1hKmNjwmGavukx/IzVL2fUgHLygpEHx0TsLCK/99kqK',
    role: 'admin',
    phone: '+966541938377',
  },
  {
    name: 'HDHcontact',
    email: 'contact@hdhderma.com',
    password: '$2b$12$R5JY.IE0S1xWtlMBBr4/j.Qq6kW2o0q3g6fAyenQTnmXgIeKQRHFK',
    role: 'user',
    phone: '+966555555555',
  },
  {
    name: 'pharmacy',
    email: 'niqa.pharmacy2017@gmail.com',
    password: '$2b$12$f2lDBOFT0cNhv9Hr6CvyDe2ohTNous/Tz4EJvvZRQgOOT080k6lXS',
    role: 'user',
    phone: '+966545082773',
  },
] as const

export default businessSeedUsers
