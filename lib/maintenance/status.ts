export const cadence = {
  'payment-recovery': 10,
  'stock-reservations': 10,
  zatca: 15,
  'inventory-reconciliation': 60,
} as const

export type Job = keyof typeof cadence
export const jobs = Object.keys(cadence) as Job[]
export const leaseMs = 5 * 60_000

export type Execution = {
  id: string
  startedAt: Date
  finishedAt?: Date
  httpStatus?: number
  outcome: 'running' | 'success' | 'failure' | 'interrupted'
}

export type JobState = {
  _id: Job
  lastSuccessAt?: Date
  activeUntil?: Date
  history: Execution[]
}

// An active run never clears an older failure or advances the success heartbeat.
export function jobHealth(rows: JobState[], now = Date.now()) {
  return jobs.map(job => {
    const row = rows.find(item => item._id === job)
    const latest = row?.history.at(-1)
    const completed = row?.history.findLast(run => run.outcome !== 'running')
    const lastSuccess = row?.lastSuccessAt?.getTime()
    const overdue = lastSuccess === undefined || now - lastSuccess > cadence[job] * 2 * 60_000 + leaseMs
    const stalled = latest?.outcome === 'running' && (row?.activeUntil?.getTime() ?? 0) <= now
    const status = stalled ? 'stalled'
      : completed && completed.outcome !== 'success' ? 'failed'
      : !latest ? 'never'
      : overdue ? 'overdue'
      : latest.outcome === 'running' ? 'running' : 'healthy'
    return {
      job, status, intervalMinutes: cadence[job],
      lastSuccessAt: row?.lastSuccessAt ?? null,
      lastStartAt: latest?.startedAt ?? null,
      lastHttpStatus: completed?.httpStatus ?? null,
      alert: status !== 'healthy' && status !== 'running',
    }
  })
}
