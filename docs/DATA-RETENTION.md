# Data Retention, Export & Deletion Policy

> Technical implementation notes. Legal counsel must confirm final retention
> periods against Saudi PDPL, VAT/ZATCA rules and the live privacy policy.

## Customer self-service

Signed-in customers can use **Account → Login & security → Privacy and data**:

- **Export my data** — downloads a JSON copy of profile, saved addresses,
  orders, invoices/credit notes and reviews (`exportAccountData`).
- **Delete my account** — requires the current password (when set) and typing
  `DELETE`. It immediately:
  - replaces the profile with `Deleted User` and an unguessable
    `deleted+<id>@deleted.invalid` address,
  - removes password sign-in (random password hash), phone numbers, verified
    phones, saved addresses, browsing history, pending email/OTP/reset tokens
    and MFA secrets/recovery codes,
  - removes OAuth account links and adapter sessions so Google sign-in cannot
    re-enter the anonymized account,
  - increments `tokenVersion` to revoke every existing JWT and records
    `accountDeletedAt`,
  - writes an `account.delete` audit entry without retaining the old email.
- Admin accounts cannot self-delete; transfer the admin role first.

## Retention schedule

| Data | Retention | Basis / action |
|---|---|---|
| Account profile, addresses, phone, browsing history, MFA data | Until deletion request, then anonymized/removed immediately | Consent / account service |
| Orders, invoices and credit notes (immutable ZATCA records) | At least the statutory tax retention period required by ZATCA/VAT (confirm with counsel; currently default **6 years**) | Legal obligation — kept after account deletion under the anonymized user id |
| Payment events (`PaymentEvent`) | Same period as orders, or 5 years | Financial audit / dispute handling |
| Refund, return and inventory adjustment history | Same period as orders | Financial audit |
| Session revocation denylist entries (Redis) | Token remaining lifetime, capped at 30 days | Security |
| Password reset / email OTP tokens | 30 min / 3 min expiry, single-use | Security |
| Server logs | 30 days (Vercel/log-drain retention); no emails, phones or tokens by policy | Operations |
| Cookie consent choice | Browser localStorage until cleared | Consent |

Orders/invoices retained after account closure no longer expose a live login:
the user document is anonymized and OAuth/password sign-in is removed. Invoice
snapshots are immutable by design (ZATCA requirement) and contain the buyer
details captured at issue time; this is disclosed in the deletion confirmation
copy and must match the live privacy policy.

## Operational deletion/export requests

If a customer cannot use the self-service page:

1. Verify ownership through the registered email inbox.
2. Export with the same fields as `exportAccountData` (or ask the customer to
   sign in and download).
3. Run the self-service deletion from the customer's signed-in session, or
   anonymize the user document with the same fields and remove `accounts` /
   `sessions` rows for the user id.
4. Record the request date, verification method and completion timestamp in
   the support log (no extra copy of PII).

## Cleanup jobs / scripts

- `npm run migrate:email-index` — verifies duplicate emails and creates the
  case-insensitive unique index.
- `npm run migrate:open-orders` — closes duplicate/stale pending orders and
  synchronizes order indexes (including `open_order_cart_unique`).
- Stale held reservations are released by `/api/cron/stock-reservations`;
  abandoned pending orders exceeding the reservation TTL are cancelled.
