import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { MongoMemoryReplSet } from 'mongodb-memory-server-core'

async function run() {
  const systemBinary = process.env.MONGOMS_SYSTEM_BINARY?.trim()
  if (systemBinary) {
    if (!existsSync(systemBinary)) {
      throw new Error(`MONGOMS_SYSTEM_BINARY does not exist: ${systemBinary}`)
    }
    // The supplied local binary is used directly; never attempt a download.
    process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false'
  }
  const replica = await MongoMemoryReplSet.create({
    binary: {
      version: '7.0.24',
      ...(systemBinary ? { systemBinary } : {}),
    },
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
    const dbName = 'ev_integration_' + Date.now()
    const uri = replica.getUri(dbName)
    if (
      !/^mongodb:\/\/127\.0\.0\.1:\d+\/ev_integration_\d+\?replicaSet=[\w-]+$/.test(
        uri
      )
    ) {
      throw new Error('Refusing to run integration tests without a local disposable URI')
    }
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
        '--test-timeout=40000',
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
    await replica.stop({ doCleanup: true, force: true })
  }
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
