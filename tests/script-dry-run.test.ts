import assert from 'node:assert/strict'
import { test } from 'node:test'

import { isDryRun } from '../lib/script-dry-run'

test('script dry-run: accepts CLI flags and env overrides', () => {
  assert.equal(isDryRun(['node', 'script', '--dry-run'], {}), true)
  assert.equal(isDryRun(['node', 'script', '--dry'], {}), true)
  assert.equal(isDryRun(['node', 'script'], { DRY_RUN: '1' }), true)
  assert.equal(isDryRun(['node', 'script'], { npm_config_dry_run: 'true' }), true)
})

test('script dry-run: defaults to applying changes when not requested', () => {
  assert.equal(isDryRun(['node', 'script'], {}), false)
  assert.equal(isDryRun(['node', 'script'], { npm_config_dry_run: 'false' }), false)
})
