import assert from 'node:assert/strict'
import { test } from 'node:test'
import mongoose from 'mongoose'
import { connectToDatabase } from '../lib/db'

test('concurrent callers share one attempt and can retry after rejection', async (t) => {
  let attempts = 0
  t.mock.method(mongoose, 'connect', async () => {
    if (++attempts === 1) throw new Error('offline')
    // Real Mongoose sets connection.name from the pinned dbName on connect.
    ;(mongoose.connection as unknown as { name?: string }).name = 'test'
    return mongoose
  })
  const connect = () => connectToDatabase('mongodb://localhost/test')
  await Promise.all([
    assert.rejects(connect(), /offline/),
    assert.rejects(connect(), /offline/),
  ])
  assert.equal(attempts, 1)
  assert.equal(await connect(), mongoose)
  assert.equal(attempts, 2)
})
