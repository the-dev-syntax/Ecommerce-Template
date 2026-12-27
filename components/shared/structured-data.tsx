type JsonLdValue = Record<string, unknown> | Record<string, unknown>[]

/**
 * Renders schema.org JSON-LD. `<` is escaped so values coming from product or
 * settings content cannot break out of the script element.
 */
export default function StructuredData({ data }: { data: JsonLdValue }) {
  const json = JSON.stringify(data).replace(/</g, '\\u003c')
  return (
    <script
      type='application/ld+json'
      dangerouslySetInnerHTML={{ __html: json }}
    />
  )
}
