# Naqaa Elseha Pharmacy Storefront

Production storefront for **Naqaa Elseha Pharmacy** (HDH Derma) — a
Saudi-focused skincare and pharmacy store (SAR base currency, 15% VAT, ZATCA
Phase 1/2 invoicing, Mada / Apple Pay / STC Pay via Moyasar; Stripe/PayPal are
disabled, COD starts hidden and can be enabled later).

Built with Next.js 15 App Router, React 19, next-intl (en-US, ar, fr), Tailwind
CSS, MongoDB/Mongoose and Auth.js v5.

## Quick start

```bash
npm ci
cp .env.example .env.local   # fill MONGODB_URI, AUTH_SECRET, provider keys
npm run seed                 # development data only — never run against production
npm run dev
```

Node.js 22+ is required (`.nvmrc` pins 22).

## Verification gates

Run these one at a time on Windows to avoid memory pressure. The build is
configured for constrained RAM (single worker, no build-time ESLint; `npm run
lint` is the dedicated lint gate):

```bash
npx tsc --noEmit
npm run lint
npm test
npm run i18n:check
npm run check:seed-data
npm run check:production-data
npm run build
npm run check:client-bundle
```

`npm run check:production` validates the live production environment (server
keys, no sandbox keys, ZATCA production state). Do not run it against local
development values.

## Production launch

`README-production.md` is the single launch gate and sign-off checklist. It
covers the external actions that require business access (live provider
onboarding, DNS, backups, monitoring, ZATCA CSID, production seed, live payment
tests). Everything that can be completed in code has been implemented and
marked done there.

Operational references:

- `docs/OPERATIONS.md` — cron schedules, health check, Redis outage matrix,
  monitoring/alerting, performance and accessibility budgets, backup/rollback.
- `docs/DATA-RETENTION.md` — retention schedule and account deletion/export
  behaviour (Saudi PDPL / tax retention).

## Architecture overview

- `app/[locale]/…` — storefront, account, checkout, invoice and admin pages.
- `app/api/…` — payment webhooks (`moyasar`, `stripe`, `paypal`, unified
  `payments/[provider]`), cron jobs, health, uploads, maintenance status.
- `lib/actions/…` — server actions (orders, products, users, settings,
  shipping, inventory, returns, privacy, security/MFA, contact, audit).
- `lib/orders/…` — fulfillment, stock reservations, payment recovery and
  PayPal reconciliation.
- `lib/payments/…` — payment provider adapters and idempotent payment events.
- `lib/mfa.ts` — TOTP/recovery-code MFA helpers (secrets encrypted at rest).
- `lib/audit.ts` — sanitized admin audit log writer.
- `lib/logger.ts` — structured JSON logger with PII redaction.
- `lib/email-retry.ts` + `emails/` — Resend transactional templates with retry.
- `lib/rate-limit.ts` — Upstash limiters with documented fail-open/closed
  policies.
- `middleware.ts` — locale routing, auth guards, admin MFA gate, maintenance
  mode gate.
- `.github/workflows/store-maintenance.yml` — scheduled maintenance jobs.
- `messages/*.json` — en-US / ar / fr copy (key sets are checked in CI).

## Changes made in this completion pass

- **Launch blockers**: added `vercel.json` cron schedules; removed unused
  QStash dependency/env; enforced maintenance mode in middleware with a
  controlled 503 page while admins can still sign in; removed the temporary
  `/api/debug-ip` route; CI now runs client-bundle and production audit checks.
- **Payments**: added signed PayPal capture webhook
  (`/api/webhooks/paypal`) and a cron reconciliation path for captured but
  unfulfilled orders; added a partial unique index for open orders plus
  race-safe duplicate-key handling and an index migration script.
- **Admin security**: added TOTP two-factor authentication with recovery codes
  and an admin enrolment gate, plus a sanitized queryable audit log for
  settings, users, orders, products, reviews, shipping rates, pages and MFA.
- **Privacy**: self-service account data export and account deletion
  (anonymizes profile, removes OAuth links/sessions, retains tax records),
  terms acceptance evidence at sign-up, and a retention policy document.
- **Reliability**: branded error boundary and global error page without raw
  server messages; `/api/health` DB readiness probe; Resend retry with
  exponential backoff and admin receipt resend; structured PII-safe logger.
- **SEO/PWA**: Organization/WebSite/Product JSON-LD, manifest and generated
  PWA/apple icons, `/cart` removed from sitemap, `noindex` on private/thin
  pages.
- **Product/contact**: added a rate-limited honeypot-protected contact form to
  the contact page; completed HDH catalogue entries and fixed image case.
- **Accessibility/UX**: labels and status roles on new forms; documented
  manual a11y/performance checks in `docs/OPERATIONS.md`.
- **Internal product expiry**: added an optional `expiryDate` on products for
  perishable items (creams, supplements) while leaving it empty for apparel,
  watches and other non-expiring goods. It is editable only in the admin
  product form, stored as a UTC end-of-day date, excluded from every public
  product query/payload, and evaluated by `lib/product-expiry.ts`
  (`getProductExpiryStatus` / `isProductExpired` / `getExpiryAlerts`) for
  internal logic. Admins see expiry badges in the product list, form and edit
  page, an expiry-alerts table in Inventory, and expiry counts on the
  dashboard; expired products cannot be published, reserved, priced into an
  order or kept in the cart. The production catalogue in
  `lib/real-production-data.ts` (121 Naqaa products + 3 HDH skincare
  products) sets expiry dates where applicable; the development seed keeps its
  own dates. All storefront personalization (brand, domain, contact, legal
  info, logos, colors, font, social links, copy, site/SEO descriptions,
  navigation, features, carousel and payment options) lives in
  `lib/business-starting-info.ts`, which is imported by the defaults, settings
  model, manifest, email sender constants, MFA issuer, error page and
  production seed. Initial seed accounts load from the gitignored
  `.secrets/seed-users.json` via `lib/business-seed-users.ts`, so password
  hashes never enter git or client code; delete that file and rotate the
  passwords after seeding. The HDH wordmark renders through the inline
  currentColor `components/shared/brand-logo.tsx` on themed surfaces
  (header, admin bar, footer, auth, checkout) plus fixed `primary`, `accent`,
  `white` and `dark` SVG variants under `public/images/naqaa/logo/` for
  emails, SEO and static placements; PWA icons use the white wordmark on the
  brand primary background. Stripe and PayPal are
  permanently disabled through `commerce.disabledPaymentProviders` and are
  filtered out of checkout and admin options even if their env keys exist;
  Cash On Delivery is off by default (`features.cashOnDelivery`) and stays
  hidden until enabled later in settings.
- **Hygiene**: removed commented-out legacy code and imports across pages,
  hooks and server actions (including the dead `VerifyClientToken` block), and
  replaced the untyped `window.debounce` (`as any`) used by the admin product
  list with a typed React ref that clears on unmount.
- **Brand copy / SEO**: the English and Arabic SEO meta descriptions, short
  social bios, tagline and homepage/About intro live in
  `lib/business-starting-info.ts` (`copy.*`). Arabic pages use the Arabic SEO
  description and Organization JSON-LD short bio via `getLocalizedCopy` /
  `resolveSeoDescription` (admin-customised descriptions still win), the
  production About Us page includes both intro paragraphs, and the copy kit is
  documented in `README-production.md`.
- **Branding, palette and copy migration**: the storefront light/dark palette
  (`--primary`, `--primary-foreground`, `--ring`) and accent/font now derive
  from the admin `setting.brand` fields (`lib/colors.ts`,
  `hooks/use-color-store.ts`, `app/[locale]/layout.tsx`); the hardcoded
  Cloud Blue/Rose Quartz/Twilight palette presets and color picker were
  removed so admin brand changes are authoritative. Header wordmark suffix,
  Apple Pay label and manifest name use `lib/store-identity.ts`; homepage hero
  copy lives in `messages/*.json`. Admin charts use `resolvedTheme` so
  system-dark mode matches the active palette. `getSetting()` no longer
  rewrites admin-managed copy at read time; instead run the idempotent
  `npm run migrate:brand -- --dry-run` then `npm run migrate:brand` to migrate
  existing database settings (site copy, SEO, email sender/templates, seller
  legal names, legacy brand colors) and seeded legal pages (including the new
  shipping legal-name line and legal/storefront wording) before relying on the
  new branding. Fresh seeds already contain the migrated content. Database
  scripts detect preview mode through `lib/script-dry-run.ts` (`--dry-run`,
  `--dry`, `DRY_RUN=1`, and npm 11's `npm_config_dry_run` when npm consumes
  `--dry-run`), so previews are read-only.
- **Self-hosted fonts**: Cairo, Geist and Geist Mono woff2 subsets live under
  `public/fonts/` with `@font-face` rules in `app/globals.css`; the locale
  layout no longer imports `next/font/google`, so dev/build do not depend on
  `fonts.gstatic.com` (which broke Turbopack dev with an internal font module
  error). The admin `brand.fontFamily` setting still drives the font stack.
- **Inventory reconciliation and drift check**: Admin → Inventory shows
  per-variant available stock, held reservations, paid sales (net of restocks)
  and ledger-expected stock, with a list of drift issues. The read-only
  `/api/cron/inventory-reconciliation` endpoint (scheduled hourly by
  `.github/workflows/store-maintenance.yml`) returns `503` and logs structured
  issues when stock totals, sales counters, reservation state/quantities,
  expiry, product/variant references or the adjustment ledger diverge.
- **Catalogue sync inventory safety**: `lib/inventory/sync-catalogue.ts` now
  treats product information and inventory as separate paths. Ordinary
  `sync:production-catalogue` updates metadata (matched by stable variant ID,
  throwing a variant-migration error on identity changes) and never changes
  existing product/variant stock, sales or reviews; new products start at zero
  stock. Stock changes require the explicit `--import-stock` option (preview
  with `--dry-run`), update counts by variant ID, keep product totals equal to
  variant sums, and write `stock_import` entries to inventory adjustment
  history with previous/new quantities. `--unpublish-missing` remains required
  to hide products absent from the source catalogue.
- **Arabic experience / localization**: all remaining hardcoded UI strings in
  auth, email verification, payment success pages, checkout, account, shared
  dialogs/carousel/theme switcher, sort selectors and admin screens were moved
  into `messages/en-US.json`, `messages/ar.json` and `messages/fr.json` (key
  sets stay in sync at 1059 keys). Server-action messages are resolved in the
  request locale through `lib/action-message.ts` (English fallback outside a
  request/tests). Shipped legal/CMS pages render Arabic translations through
  `lib/localized-pages.ts` for Arabic shoppers while leaving admin-customised
  or non-seeded pages untouched; default copyright, slogan and address are
  localized by `resolveStoreCopyright`/`resolveStoreSlogan`/
  `resolveStoreAddress` while preserving admin overrides, and currency,
  payment method and sort labels are translated where displayed. Global error
  fallback text is localized by document language.
- **Hobby-plan test deployments**: `vercel.json` is temporarily removed
  because Vercel Hobby rejects the production sub-daily cron schedules at
  deploy time. Restore a `vercel.json` `crons` array with the three schedules
  documented in `docs/OPERATIONS.md` (Pro plan or external scheduler) before
  public launch; the cron routes can still be triggered manually with
  `CRON_SECRET`.
- **Database safety**: `lib/db/index.ts`, `scripts/sync-production-catalogue.ts`
  and `scripts/check-production-env.ts` now require `MONGODB_URI` to include an
  explicit database name (`lib/mongo-uri.ts`) so a URI without a path cannot
  silently connect to the default `test` database; the production env check
  also requires `NEXT_PUBLIC_SITE_URL` to use `https://`.
- **Dependencies**: refreshed to `next@15.5.31`, `resend@6.51.2`,
  `@react-email/components@1.0.12`, `mongoose@9.13.6`, `mongodb@7.10.1`
  with security overrides; `.npmrc` carries a documented `legacy-peer-deps`
  exception for the Auth.js adapter's stale `mongodb@^6` peer range.

See `README-production.md` for what still requires live business access and
manual verification before opening public traffic.
