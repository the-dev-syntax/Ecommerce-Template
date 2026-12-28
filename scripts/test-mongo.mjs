import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'

async function run() {
  const replica = await MongoMemoryReplSet.create({
    binary: { version: '7.0.24' },
    replSet: { count: 1, ip: '127.0.0.1', storageEngine: 'wiredTiger' },
    instanceOpts: [
      {
        args: [
          '--wiredTigerCacheSizeGB',
          '0.25',
          '--setParameter',
          'diagnosticDataCollectionEnabled=false',
        ],
      },
    ],
  })
  try {
    const uri = replica.getUri('ev_integration_' + Date.now())
    // Pass only the OS variables needed by Node and the TS loader. No store credentials.
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([key]) =>
        /^(path|systemroot|windir|temp|tmp|tmpdir|home|userprofile|localappdata|pathext|comspec)$/i.test(
          key
        )
      )
    )
    const result = spawn(
      process.execPath,
      [
        '--max-old-space-size=384',
        '--import',
        'tsx',
        '--test',
        '--test-timeout=25000',
        '--test-concurrency=1',
        'tests/mongo.integration.test.ts',
      ],
      {
        stdio: 'inherit',
        env: {
          ...env,
          NODE_ENV: 'test',
          EV_TEST_MONGODB_URI: uri,
          MONGODB_URI: uri,
        },
      }
    )
    // Keep draining MongoDB output while the tests run.
    const [code] = await once(result, 'close')
    process.exitCode = code ?? 1
  } finally {
    await replica.stop()
  }
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
