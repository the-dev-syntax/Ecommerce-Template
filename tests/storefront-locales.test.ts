import assert from 'node:assert/strict'
import test from 'node:test'
import { createTranslator } from 'next-intl'
import en from '../messages/en-US.json'
import ar from '../messages/ar.json'
import fr from '../messages/fr.json'

for (const [locale, messages] of Object.entries({ 'en-US': en, ar, fr })) {
  test(locale + ' translates the Naqaa categories and renders checkout sentences', () => {
    const t = createTranslator({ locale, messages, onError: error => { throw error } })
    for (const category of ['BEAUTY', 'Baby Care', 'Hair Care', 'Health Care', 'Oral Care', 'Personal Care'] as const) {
      assert.ok(t(category).trim())
    }
    if (locale === 'fr') assert.equal(t('Hair Care'), 'Soins capillaires')
    for (const key of ['returnsPolicy', 'orderAgreement', 'agreementNotice'] as const) {
      const copy = t.rich(key, {
        siteName: 'Naqaa',
        privacyLink: text => text,
        conditionsLink: text => text,
        policyLink: text => text,
      })
      assert.equal(typeof copy, 'string')
      assert.match(String(copy), /Naqaa/)
      assert.doesNotMatch(String(copy), /_/)
      assert.match(String(copy), /\.$/)
    }
  })
}
