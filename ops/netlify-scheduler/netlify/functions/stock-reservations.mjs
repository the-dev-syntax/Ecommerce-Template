import { dispatch } from '../../dispatch.mjs'

export const config = { schedule: '8,18,28,38,48,58 * * * *' }

export default async function handler() {
  return dispatch('stock-reservations', Netlify.env.get('CRON_SECRET'))
}
