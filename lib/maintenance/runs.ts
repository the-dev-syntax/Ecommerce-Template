import { randomUUID } from 'node:crypto'
import mongoose from 'mongoose'
import { connectToDatabase } from '@/lib/db'
import { jobHealth, jobs, leaseMs, type Job, type JobState, type Execution } from './status'

async function collection() {
  await connectToDatabase()
  return mongoose.connection.db!.collection<JobState>('maintenance_jobs')
}

// One bounded document per job. The built-in _id index arbitrates concurrent
// upserts even on installations where Mongoose automatic indexing is disabled.
export async function beginRun(job: Job, now = new Date()) {
  const records = await collection()
  const run: Execution = { id: randomUUID(), startedAt: now, outcome: 'running' }
  try {
    await records.updateOne(
      { _id: job, $or: [{ activeUntil: { $exists: false } }, { activeUntil: { $lte: now } }] },
      [{
        $set: {
          activeUntil: new Date(now.getTime() + leaseMs),
          history: {
            $concatArrays: [
              { $map: {
                input: { $slice: [{ $ifNull: ['$history', []] }, -255] },
                as: 'prior',
                in: { $cond: [
                  { $eq: ['$$prior.outcome', 'running'] },
                  { $mergeObjects: ['$$prior', { outcome: 'interrupted', finishedAt: '$activeUntil' }] },
                  '$$prior',
                ] },
              } },
              [run],
            ],
          },
        },
      }],
      { upsert: true }
    )
    return run.id
  } catch (error) {
    if ((error as { code?: number }).code === 11000) return null
    throw error
  }
}

export async function finishRun(job: Job, id: string, httpStatus: number, now = new Date()) {
  const records = await collection()
  const success = httpStatus === 200
  const result = await records.updateOne(
    { _id: job, history: { $elemMatch: { id, outcome: 'running' } } },
    {
      $set: {
        'history.$.outcome': success ? 'success' : 'failure',
        'history.$.finishedAt': now,
        'history.$.httpStatus': httpStatus,
        ...(success && { lastSuccessAt: now }),
      },
      $unset: { activeUntil: '' },
    }
  )
  if (!result.matchedCount) throw new Error('Maintenance run no longer owns its lease')
}

export async function maintenanceHealth() {
  const records = await collection()
  // The latest run, plus the preceding outcome if a run is in progress.
  const states = await records.find({ _id: { $in: jobs } }, {
    projection: { history: { $slice: -2 } },
  }).toArray()
  return jobHealth(states)
}
