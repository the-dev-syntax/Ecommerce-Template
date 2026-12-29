import { checkMaintenance } from '@/lib/cron-auth'

// A separate path also keeps manual checks harmless during a rolling deploy.
export const GET = checkMaintenance
