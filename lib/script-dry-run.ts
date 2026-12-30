/**
 * Detect preview mode for database scripts.
 *
 * npm 11 consumes `--dry-run` as an npm config flag instead of forwarding it
 * to the script, exposing it as `npm_config_dry_run=true`. Checking all forms
 * keeps `npm run <script> -- --dry-run` safe.
 */
export function isDryRun(
  argv: string[] = process.argv,
  env: Record<string, string | undefined> = process.env
): boolean {
  return (
    argv.includes('--dry-run') ||
    argv.includes('--dry') ||
    env.DRY_RUN === '1' ||
    env.npm_config_dry_run === 'true'
  )
}
