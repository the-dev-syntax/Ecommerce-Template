import { dispatch } from './dispatch.mjs'

await dispatch('readiness', process.env.CRON_SECRET)
console.log('Live readiness accepted (204)')
