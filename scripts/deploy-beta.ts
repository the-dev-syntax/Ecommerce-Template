import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { betaConfig } from '../lib/deployment-profile'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const EXCLUDED_PREFIXES = [
  'node_modules',
  '.next',
  '.git',
  '.netlify',
  '.vercel',
  '.secrets',
  'ops/netlify-scheduler',
  'tests',
  '.github',
  '.agents',
  '.opencode',
  '.vscode',
  'docs',
  'coverage',
]

const EXCLUDED_FILES = new Set([
  'tsconfig.tsbuildinfo',
  'next-env.d.ts',
  '.DS_Store',
])

export function isExcludedFromBetaStage(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, '/')
  if (normalized.split('/').some((part) => part === '.env' || part.startsWith('.env.'))) {
    return true
  }
  if (EXCLUDED_FILES.has(normalized)) return true
  return EXCLUDED_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  )
}

function listCurrentRepoFiles(repoRoot: string): string[] {
  const tracked = spawnSync('git', ['ls-files', '-z'], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 50 * 1024 * 1024,
  })
  if (tracked.status !== 0) throw new Error('Unable to list git-tracked files')
  const untracked = spawnSync(
    'git',
    ['ls-files', '-z', '--others', '--exclude-standard'],
    {
      cwd: repoRoot,
      encoding: 'utf8',
      maxBuffer: 50 * 1024 * 1024,
    }
  )
  if (untracked.status !== 0) throw new Error('Unable to list untracked files')
  const files = new Set<string>()
  for (const chunk of [tracked.stdout, untracked.stdout]) {
    for (const file of chunk.split('\0')) {
      if (!file) continue
      if (isExcludedFromBetaStage(file)) continue
      if (!existsSync(join(repoRoot, file))) continue
      if (!statSync(join(repoRoot, file)).isFile()) continue
      files.add(file)
    }
  }
  return [...files].sort()
}

export function stageBetaDeploy(options: {
  repoRoot?: string
  destination?: string
} = {}): {
  directory: string
  files: string[]
} {
  const repoRoot = options.repoRoot || REPO_ROOT
  const dest =
    options.destination ||
    mkdtempSync(join(tmpdir(), 'ev-beta-deploy-'))
  if (existsSync(dest)) {
    for (const entry of readdirSync(dest)) {
      rmSync(join(dest, entry), { recursive: true, force: true })
    }
  } else {
    mkdirSync(dest, { recursive: true })
  }

  const files = listCurrentRepoFiles(repoRoot)
  for (const file of files) {
    const target = join(dest, file)
    mkdirSync(dirname(target), { recursive: true })
    copyFileSync(join(repoRoot, file), target)
  }

  const required = [
    'netlify.toml',
    'scripts/beta-guard.ts',
    'lib/beta-config.json',
    'lib/deployment-profile.ts',
    'lib/beta-guard.ts',
    'package.json',
    'package-lock.json',
    'next.config.ts',
  ]
  for (const rel of required) {
    if (!existsSync(join(dest, rel))) {
      throw new Error(`Beta stage is missing required file: ${rel}`)
    }
  }
  if (existsSync(join(dest, '.env.local'))) {
    throw new Error('Refusing to stage .env.local for beta deployment')
  }
  if (existsSync(join(dest, 'ops/netlify-scheduler'))) {
    throw new Error('Refusing to stage the standalone scheduler in beta')
  }
  if (existsSync(join(dest, 'node_modules')) || existsSync(join(dest, '.next'))) {
    throw new Error('Beta stage must not contain build or dependency directories')
  }
  const netlifyToml = readFileSync(join(dest, 'netlify.toml'), 'utf8')
  if (!netlifyToml.includes('scripts/beta-guard.ts')) {
    throw new Error('Beta stage netlify.toml must run the beta guard')
  }
  if (!netlifyToml.includes('DEPLOY_TARGET = "beta"')) {
    throw new Error('Beta stage netlify.toml must set DEPLOY_TARGET=beta')
  }
  if (/\[\[cron\]\]|functions\s*=/.test(netlifyToml)) {
    throw new Error('Beta netlify.toml must not schedule jobs or include scheduler functions')
  }
  return { directory: dest, files }
}

function run(command: string, args: string[], cwd: string): void {
  const useShell = /\.(cmd|bat)$/i.test(command)
  const result = spawnSync(command, args, {
    cwd,
    stdio: 'inherit',
    shell: useShell,
    env: process.env,
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`Command failed: ${basename(command)} ${args[0]}`)
  }
}

async function main() {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const keep = args.includes('--keep')
  const messageIndex = args.indexOf('--message')
  const message =
    messageIndex >= 0 && args[messageIndex + 1]
      ? args[messageIndex + 1]
      : 'Deploy beta storefront'

  const staged = stageBetaDeploy({})
  console.log(
    `Staged ${staged.files.length} beta files in a clean temporary directory.`
  )
  try {
    if (dryRun) {
      console.log('Beta deploy dry-run passed; no deployment performed.')
      return
    }
    const netlifyBin = process.env.NETLIFY_BIN || 'netlify'
    run(netlifyBin, ['link', '--id', betaConfig.netlifySiteId], staged.directory)
    run(
      netlifyBin,
      [
        'deploy',
        '--remote',
        '--prod',
        '--yes',
        '--site',
        betaConfig.netlifySiteId,
        '--message',
        message,
      ],
      staged.directory
    )
  } finally {
    if (!keep) {
      rmSync(staged.directory, { recursive: true, force: true })
    } else {
      console.log(`Kept staged directory: ${staged.directory}`)
    }
  }
}

const isMain =
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
}
