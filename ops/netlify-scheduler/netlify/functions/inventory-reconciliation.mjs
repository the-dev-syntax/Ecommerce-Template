import { dispatch } from '../../dispatch.mjs'

export const config = { schedule: '17 * * * *' }

export default async function handler() {
  return dispatch('inventory-reconciliation', Netlify.env.get('CRON_SECRET'))
}
