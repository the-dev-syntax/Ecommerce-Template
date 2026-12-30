import { dispatch } from '../../dispatch.mjs'

export const config = { schedule: '6,21,36,51 * * * *' }

export default async function handler() {
  return dispatch('zatca', Netlify.env.get('CRON_SECRET'))
}
