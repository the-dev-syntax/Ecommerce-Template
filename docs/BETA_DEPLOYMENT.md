# Beta deployment (`naqaa-hdhderma-beta`)

The beta storefront is deployed from this repository. Beta-only safeguards are
version-controlled in shared code and never maintained as a copied application.

## Profile selection

`lib/deployment-profile.ts` selects the beta profile explicitly through
`DEPLOY_TARGET=beta` / `NEXT_PUBLIC_DEPLOY_TARGET=beta`, and fail-safes to beta
when the canonical site origin or Netlify site identity is beta. It is
independent of `NODE_ENV`. Production/Vercel behavior is unchanged when the
profile is not beta.

Non-secret beta settings are committed in `netlify.toml`:

- `DEPLOY_TARGET=beta`, `NEXT_PUBLIC_DEPLOY_TARGET=beta`
- `NEXT_PUBLIC_SITE_URL=https://beta.hdhderma.com`
- `TRUSTED_IP_HEADER=x-nf-client-connection-ip`
- `X-Robots-Tag: noindex, nofollow, noarchive` for all paths

Secrets remain only in Netlify environment variables for the beta project:
`MONGODB_URI` (Atlas `/test` on the beta cluster), `AUTH_SECRET`,
`UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` (beta `codex-preview`
instance), and `RESEND_API_KEY` (beta key).

## Build and runtime safeguards

- `scripts/beta-guard.ts` runs before `next build` and fails on missing/invalid
  beta target, site URL, MongoDB URI, Auth secret, Redis URL/token, Resend key,
  or live credentials; `next.config.ts` repeats validation at config load.
- `lib/mongo-uri.ts`, `lib/db/index.ts`, `lib/db/client.ts` require the beta
  cluster host and exact `test` database, pin `dbName`, and verify the connected
  database name for Mongoose and the native Auth adapter client.
- `lib/redis.ts` validates the beta Upstash host and token before creating the
  client.
- `emails/index.tsx` uses the normalized beta Resend key, requires the test
  mailbox sender/reply-to, and restricts recipients to `contact@hdhderma.com`.
- `app/[locale]/layout.tsx` renders the beta test-store banner and noindex
  metadata only in the beta profile.

## Deploying

Prerequisites: authenticated Netlify CLI (or set `NETLIFY_BIN` to its path) and
the beta environment variables above in Netlify.

```powershell
# Validate locally without deploying
node --import tsx scripts/deploy-beta.ts --dry-run

# Remote build + production deploy to beta.hdhderma.com only
node --import tsx scripts/deploy-beta.ts --message "Describe change"
```

The deploy script stages a clean temporary folder using the current repository
files, excludes `.env*`, `.secrets`, `.vercel`, `.netlify`, tests, docs, and
`ops/netlify-scheduler`, verifies required beta files and that the scheduler is
not included, links only the committed beta site id, and uses Netlify remote
build (`--remote --prod`). The temporary folder is removed afterward.
