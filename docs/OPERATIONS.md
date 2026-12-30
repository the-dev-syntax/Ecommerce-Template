# Operations Runbook

## Scheduled jobs

Netlify project hdh-store-scheduler runs the four functions under ops/netlify-scheduler against https://www.hdhderma.com only. Keep one scheduler. GitHub Actions is manual readiness only. Check Netlify team credit usage alongside the beta project.

To update, copy only the tracked contents of ops/netlify-scheduler into a clean folder outside the app. From there run `netlify link --id 5d83d4a9-bcd4-485d-91f4-93fb7356932c` and `netlify deploy --remote --prod --yes`. The remote build runs simulated tests and requires a live readiness 204 before publishing. Verify the four schedules on the published deploy. Pushing the app alone does not update Netlify.

| Route | Schedule (UTC) | Purpose |
|---|---|---|
| `/api/cron/stock-reservations` | every 10 min | Release expired stock holds and cancel abandoned pending orders |
| `/api/cron/payment-recovery` | every 10 min | Retry pending provider refunds + reconcile captured PayPal orders |
| `/api/cron/zatca` | every 15 min | Retry pending ZATCA invoice/credit-note submissions |
| `/api/cron/inventory-reconciliation` | hourly (`17 * * * *`) | Compare stock, active reservations, paid sales and the inventory ledger; return 503 and log drift when any mismatch is found |

Set CRON_SECRET in the scheduler project (Production builds and functions) and GitHub repository secrets to match the live server. Never add database or payment keys to the scheduler.
Each caller sends an Authorization bearer header. Requests without valid
credentials cannot acquire a lease. Manual workflow dispatch performs only
a read-only readiness check (204). Never use a job URL as an uptime probe.

Each authenticated job takes a five-minute lease before executing. An
overlap returns 409. The timer waits 22 seconds without retrying. If a run times out, inspect its status before retrying. A completed
job must return 200 and the matching X-Maintenance-Job response header.
Check Netlify function logs for network and authentication failures before the store receives a job.

Admin → Overview shows the latest status, HTTP failure and last success.
The panel checks once per minute while visible and when reopened. Failed
runs, no history, a stalled lease, or no success for two intervals plus
five minutes (25, 35 or 125 minutes) trigger warnings. The next success
clears the warning. This is dashboard-only monitoring. Nobody receives
messages when the dashboard is closed. Each database has its own history,
so previews without a scheduler will show no runs.

MongoDB maintenance_jobs holds the last 256 attempts per job. It stores
IDs, times, outcomes and HTTP status only. If a worker disappears, the
next owner records the abandoned attempt as interrupted. If monitoring
storage is unavailable the job fails closed. Check Netlify, host logs,
database connectivity, the configured secret and ZATCA_ENV as applicable.
After restoring service, verify fresh successful timestamps for all jobs.

## Health and monitoring

- `GET /api/health` returns `200 {status:"ok",database:"up",version,…}` after a
  MongoDB ping and `503` when the database is unreachable. It never exposes
  secrets. Point the uptime monitor here.
- Structured server logs are JSON lines (`level`, `timestamp`, `message`,
  `context`) written through `lib/logger.ts`, which masks emails, Saudi phone
  numbers, bearer tokens, JWTs and provider keys, and drops sensitive keys.
- The client error boundaries log `message`/`digest` only and optionally POST a
  minimal payload to `NEXT_PUBLIC_ERROR_REPORTING_ENDPOINT` (set this to a
  Sentry tunnel/log-drain endpoint if used).
- Recommended alerts (configure in Vercel log drain / Sentry / uptime tool):
  5xx rate, failed webhook events (`PaymentEvent.status = failed`), cron
  non-200 responses, `manual_review` orders (`status: 'manual_review'`), and
  ZATCA submissions failing repeatedly.
- Use only `/api/health` for unauthenticated uptime checks. Inventory
  reconciliation drift is reported through `/api/cron/inventory-reconciliation`
  (503 on drift, with details also shown in Admin → Inventory).

## Redis / Upstash outage matrix (`lib/rate-limit.ts`)

All limiter calls time out after 3 seconds.

| Flow | Policy | Rationale |
|---|---|---|
| Sign-in, registration/email, password reset, OTP verification, contact form | **Fail closed** with a controlled retryable message | Prevent brute force / mail abuse while Redis is down |
| Cart repricing, catalogue reads, currency switch, phone verification rate limits | **Fail open** and log | Keep browsing/checkout usable; server-side stock, pricing and Tawked verification still run |
| Session revocation denylist | **Fail open** in Redis but mirrored in MongoDB (`revoked-session` collection) and tokenVersion/passwordChangedAt checks still apply | A Redis outage must not take auth down; revoked devices remain blocked via DB mirror |

Test in staging by stopping Upstash and confirming the table behaviour.

## Backups and rollback

- Enable MongoDB Atlas continuous backups / PITR with retention covering at
  least the statutory invoice retention period. Perform a restore drill to a
  separate database and boot the app against it.
- Rollback steps:
  1. Enable maintenance mode in Admin → Settings (public sees 503; admins keep
     access).
  2. `vercel rollback <previous-deployment-id>` (or promote the previous
     deployment in the Vercel dashboard).
  3. Confirm DB migrations are backward compatible (new indexes are additive;
     user/order fields are optional; `scripts/migrate-open-order-index.ts`
     only closes abandoned orders). Restore a snapshot only if a destructive
     migration ran.
  4. Smoke test home, product, search, sign-in, admin and `/api/health`, then
     disable maintenance.
  5. Record incident, root cause and follow-up.

## Performance budgets (measure before public launch)

Targets on mobile 4G (Lighthouse/field data):

- Home, product, search: LCP < 2.5s, INP < 200ms, CLS < 0.1.
- Cart and checkout entry: LCP < 3.0s, INP < 200ms, CLS < 0.1.
- Keep product/carousel images optimized and sized; verify no layout shift on
  product gallery, reviews and header.
- Re-measure after release and after any new third-party script (analytics
  scripts must be gated by cookie consent).

## Accessibility pass checklist (critical purchase path)

Verify keyboard order, visible focus rings, labels/error associations, alt
text, colour contrast and RTL Arabic layout on: home → search/filters →
product (variant select, add to cart) → cart → sign-in → checkout → payment →
invoice. Run axe/Lighthouse accessibility audit with zero critical violations.
New forms (sign-up terms checkbox, MFA security page, privacy page, contact
form) include labels, `role="status"` messages and keyboard-accessible
controls.

## Security response headers

Defined in `next.config.ts`: `X-Content-Type-Options`, `X-Frame-Options`,
CSP `frame-ancestors/object-src/base-uri`, `Referrer-Policy`,
`Permissions-Policy`, `X-Permitted-Cross-Domain-Policies`, and HSTS in
production. Header-only routes (`/api/health`, `/api/maintenance`) are excluded
from locale middleware by the matcher.
