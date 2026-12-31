import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const forms = [
  'app/[locale]/(auth)/forgot-password/forgot-password-form.tsx',
  'app/[locale]/(auth)/reset-password/reset-password-form.tsx',
  'app/[locale]/(auth)/sign-in/credentials-signin-form.tsx',
  'app/[locale]/(auth)/sign-up/signup-form.tsx',
  'app/[locale]/(root)/account/manage/password/password-form.tsx',
  'app/[locale]/(root)/account/manage/email/email-form.tsx',
]

test('auth and password forms cannot natively submit before hydration', () => {
  for (const relativePath of forms) {
    const source = readFileSync(join(process.cwd(), relativePath), 'utf8')
    assert.match(source, /useIsMounted/, `${relativePath}: missing hydration hook`)
    assert.match(
      source,
      /type=\{isMounted \? 'submit' : 'button'\}/,
      `${relativePath}: submit type must wait for mount`
    )
    assert.match(
      source,
      /disabled=\{!isMounted \|\|/,
      `${relativePath}: submit button must be disabled until mounted`
    )
    assert.match(
      source,
      /inert=\{!isMounted\}/,
      `${relativePath}: form must be inert until mounted to block implicit Enter submission`
    )
  }
})

test('password recovery forms guard duplicate submissions and action failures', () => {
  for (const relativePath of forms.slice(0, 2)) {
    const source = readFileSync(join(process.cwd(), relativePath), 'utf8')
    assert.match(source, /submittingRef/, `${relativePath}: missing duplicate guard`)
    assert.match(source, /try \{/, `${relativePath}: missing action try/catch`)
    assert.match(source, /catch \{/, `${relativePath}: missing catch block`)
    assert.match(
      source,
      /Something went wrong, please try again/,
      `${relativePath}: missing user-facing failure message`
    )
  }
})
