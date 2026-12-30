// Only call fixed paths on the live origin. Never forward credentials on redirects.
export async function dispatch(job, secret) {
  if (!secret?.trim() || secret !== secret.trim()) throw Error('Check CRON_SECRET')
  const probe = job === 'readiness'
  const response = await fetch('https://www.hdhderma.com/api/cron/' + job, {
    headers: { Authorization: 'Bearer ' + secret },
    redirect: 'error',
    signal: AbortSignal.timeout(22000),
  }).catch(() => { throw Error(job + ' request failed or timed out') })
  await response.body?.cancel()
  if (probe ? response.status !== 204 :
      response.status !== 200 || response.headers.get('x-maintenance-job') !== job) {
    throw Error(job + ' unexpected response HTTP ' + response.status)
  }
  return new Response(null, { status: 204 })
}
