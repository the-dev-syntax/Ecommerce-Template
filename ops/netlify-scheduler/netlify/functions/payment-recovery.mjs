import { dispatch } from '../../dispatch.mjs'

export const config = { schedule: '3,13,23,33,43,53 * * * *' }

export default async function handler() {
  return dispatch('payment-recovery', Netlify.env.get('CRON_SECRET'))
}
