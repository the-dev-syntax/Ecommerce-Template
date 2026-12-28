import assert from 'node:assert/strict'
import { test } from 'node:test'

import { assertMongoDatabaseName, getMongoDatabaseName } from '../lib/mongo-uri'

test('mongo uri: extracts the database name from a standard Atlas URI', () => {
  assert.equal(
    getMongoDatabaseName(
      'mongodb+srv://user:pass@cluster0.example.mongodb.net/pharmacyproduction?retryWrites=true&appName=Cluster0'
    ),
    'pharmacyproduction'
  )
})

test('mongo uri: rejects URIs without a database name so they cannot fall back to test', () => {
  assert.equal(
    getMongoDatabaseName(
      'mongodb+srv://user:pass@cluster0.example.mongodb.net/?appName=Cluster0'
    ),
    null
  )
  assert.equal(
    getMongoDatabaseName(
      'mongodb+srv://user:pass@cluster0.example.mongodb.net?appName=Cluster0'
    ),
    null
  )
  assert.equal(
    getMongoDatabaseName(
      'mongodb+srv://user:pass@cluster0.example.mongodb.net/pharmacyproduction/?appName=Cluster0'
    ),
    null
  )
})

test('mongo uri: assertion throws a safe message without leaking the URI', () => {
  assert.throws(
    () =>
      assertMongoDatabaseName(
        'mongodb+srv://user:secret@cluster0.example.mongodb.net/?appName=Cluster0'
      ),
    (error: Error) => {
      assert.match(error.message, /database name/)
      assert.ok(!error.message.includes('secret'))
      return true
    }
  )
  assert.equal(
    assertMongoDatabaseName(
      'mongodb://localhost:27017/ev_ci?directConnection=true'
    ),
    'ev_ci'
  )
})
