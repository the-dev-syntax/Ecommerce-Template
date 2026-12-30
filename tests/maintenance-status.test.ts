import { test } from 'node:test'
import assert from 'node:assert/strict'
import { jobHealth, cadence, jobs, leaseMs, type JobState } from '../lib/maintenance/status'

test('monitor detects missing, failed, overdue and stuck jobs and clears on success', () => {
  const start = new Date('2026-04-01T00:00:00Z')
  const at = start.getTime()
  assert.equal(jobHealth([], at).filter(s => s.alert && s.status === 'never').length, 4)
  for (const job of jobs) {
    const row: JobState = {
      _id: job, lastSuccessAt: start,
      history: [{ id: 'first', startedAt: start, outcome: 'success', httpStatus: 200 }],
    }
    const status = (after: number) => jobHealth([row], at + after).find(s => s.job === job)!
    const deadline = cadence[job] * 120000 + leaseMs
    assert.equal(status(deadline).alert, false)
    assert.equal(status(deadline + 1).status, 'overdue')
    row.history.push({ id: 'second', startedAt: start, outcome: 'failure', httpStatus: 503 })
    assert.equal(status(1).status, 'failed')
    row.activeUntil = new Date(at + leaseMs)
    row.history.push({ id: 'retry', startedAt: start, outcome: 'running' })
    assert.equal(status(2).status, 'failed')
    assert.equal(status(leaseMs).status, 'stalled')
    row.history.push({ id: 'recovered', startedAt: start, outcome: 'success', httpStatus: 200 })
    assert.equal(status(3).status, 'healthy')
  }
})
