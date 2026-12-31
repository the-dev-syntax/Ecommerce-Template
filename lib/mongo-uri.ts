import { validateBetaMongoUri } from './beta-guard'
import { isBetaDeployment } from './deployment-profile'

/**
 * MongoDB connection strings without a database path silently connect to the
 * default `test` database and Mongoose autoIndex creates empty collections
 * there. Always require an explicit database name in the URI path.
 */
export function getMongoDatabaseName(uri: string): string | null {
  try {
    const parsed = new URL(uri)
    if (parsed.protocol !== 'mongodb:' && parsed.protocol !== 'mongodb+srv:') {
      return null
    }
    const raw = parsed.pathname.replace(/^\//, '')
    if (!raw || raw.includes('/')) return null
    const name = decodeURIComponent(raw)
    if (!name || name.includes('/')) return null
    return name
  } catch {
    return null
  }
}

export function assertMongoDatabaseName(
  uri: string,
  beta = isBetaDeployment()
): string {
  const name = getMongoDatabaseName(uri)
  if (!name) {
    throw new Error(
      'MONGODB_URI must include the database name in the path (for example mongodb+srv://user:pass@cluster/your-database?appName=Cluster0). A URI without a database name silently connects to the default "test" database.'
    )
  }
  if (beta) {
    return validateBetaMongoUri(uri).database
  }
  return name
}
