import betaConfig from './beta-config.json'

export type DeploymentProfile = 'beta' | 'production'

type EnvLike = Record<string, string | undefined>

function explicitTarget(env: EnvLike): string | undefined {
  const values = [env.DEPLOY_TARGET, env.NEXT_PUBLIC_DEPLOY_TARGET]
    .map((value) => value?.trim().toLowerCase())
    .filter(Boolean) as string[]
  if (!values.length) return undefined
  if (values.some((value) => value !== 'beta' && value !== 'production' && value !== 'prod')) {
    throw new Error('Invalid deployment target configuration')
  }
  const normalized = new Set(values.map((value) => (value === 'prod' ? 'production' : value)))
  if (normalized.size > 1) {
    throw new Error('Conflicting deployment target configuration')
  }
  return [...normalized][0]
}

/**
 * Deployment profile is independent of NODE_ENV. Beta is selected by an
 * explicit build/runtime target or by the beta canonical origin/site id, so an
 * omitted beta marker cannot silently turn the beta deployment into production
 * behavior.
 */
export function getDeploymentProfile(env: EnvLike = process.env): DeploymentProfile {
  const explicit = explicitTarget(env)
  if (explicit === 'beta') return 'beta'
  if (explicit === 'production') return 'production'

  if (
    env.NETLIFY_SITE_ID?.trim() === betaConfig.netlifySiteId ||
    env.SITE_NAME?.trim() === betaConfig.netlifySiteName
  ) {
    return 'beta'
  }

  const siteUrl =
    env.NEXT_PUBLIC_SITE_URL || env.NEXT_PUBLIC_SERVER_URL || env.SITE_URL
  if (siteUrl) {
    try {
      if (new URL(siteUrl.trim()).origin === betaConfig.siteOrigin) return 'beta'
    } catch {
      // Invalid URLs are rejected by the relevant config guard/getSiteUrl.
    }
  }
  return 'production'
}

export function isBetaDeployment(env: EnvLike = process.env): boolean {
  return getDeploymentProfile(env) === 'beta'
}

export { betaConfig }
