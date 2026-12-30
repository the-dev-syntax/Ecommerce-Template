export const STORE_NAME = 'HDH Store'
export const LEGAL_NAME = 'Naqaa Elseha Est.'
export const LEGAL_NAME_AR = 'مؤسسة نقاء الصحة'

const legalPages = new Set(['conditions-of-use', 'privacy-policy', 'returns-policy', 'shipping', 'terms-of-use', 'refund-policy'])

// Seeded pages and existing settings may still contain the former trading name.
export function storeCopy(value: string, slug = '') {
  const legal = legalPages.has(slug)
  return value
    .replace(/Naqaa Elseha Pharmacy\*\* \(صيدلية نقاء الصحة\)/g, STORE_NAME + '**')
    .replace(/Naqaa Elseha Pharmacy\s*\(\s*["“]Naqaa Elseha Pharmacy["”]/gi, LEGAL_NAME + ' ("' + STORE_NAME + '"')
    .replace(/Naqaa Elseha (?:Pharmacy|Est\.)/gi, legal ? LEGAL_NAME : STORE_NAME)
    .replace(/صيدلية نقاء الصحة|مؤسسة نقاء الصحة/g, legal ? LEGAL_NAME_AR : STORE_NAME)
    .replace(/{{appName}}/g, legal ? LEGAL_NAME : STORE_NAME)
}
