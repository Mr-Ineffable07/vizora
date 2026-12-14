# Cloudflare setup for checkout order records

Checkout verifies a Gmail address with a one-time code, then collects the mobile number, delivery address, and payment preference before opening WhatsApp. Orders can only be saved when the server sees a valid email session. Pages Functions save the order reference, verified email, phone, server-calculated items, and total in D1.

## Configure free Gmail OTP delivery

The checkout uses Resend's free transactional email plan (currently 3,000 emails monthly, limited to 100 daily). Create a Resend account, add and verify a domain you control, and create an API key. Resend's shared test sender only supports sending to the account owner's address, so real customers need a verified sending domain. The free tier supports up to three domains. Avoid enabling paid overages if you want to keep this free.

In Cloudflare Pages → your VIZORA project → Settings → Variables and Secrets, add these **secrets** for Production (and Preview if used):

- `RESEND_API_KEY`: the Resend API key.
- `OTP_SECRET`: a random secret of at least 32 characters. Generate one with PowerShell: `[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))`.
- `OTP_FROM`: a sender on the verified domain, for example `VIZORA <login@yourdomain.com>`.

The app accepts Gmail and Googlemail addresses, sends a six-digit code that expires in 10 minutes, limits code attempts, and keeps a signed-in session in an HttpOnly cookie for 30 days. Sending is limited to one code per address per minute. The Resend account's free daily quota is the final send cap.

Apply `migrations/0004_email_checkout_auth.sql` to the existing D1 database after the earlier order migrations. This adds OTP and session tables and an `email` column to orders. Keep the `DB` D1 binding configured as described below, then redeploy Pages.

## Bind the existing D1 database

In Cloudflare, open **Workers & Pages → your VIZORA Pages project → Settings → Bindings → Add → D1 database**. Set the variable name to exactly `DB`, select `vizora-orders`, save it for Production, and redeploy. Add the binding to Preview too if you use preview deployments.

The Functions are in the repository's root `/functions` directory. `_routes.json` scopes them to `/api/*`.

## Price verification

The order API calculates prices from the server catalog in `lib/product-catalog.js`; it ignores totals sent by the browser. When product prices or variants change in `js/products.js`, run `node scripts/sync-product-catalog.js` and commit the updated server catalog too.

For an existing database, apply `migrations/0003_store_verified_order_items.sql` if it has not already been applied, then apply `migrations/0004_email_checkout_auth.sql`. To verify a WhatsApp draft against the saved order, run:

```sql
SELECT id, email, phone_e164, status, subtotal_rupees, total_rupees, items_json
FROM orders
WHERE id = 'VZ-ORDER-REFERENCE';
```

Use the saved order record as the price source if a customer edits the prefilled WhatsApp message.

## Create the table on a new database

For a new D1 database, run `0001_orders.sql` followed by `0004_email_checkout_auth.sql` in its SQL console. The initial orders migration already creates `items_json`. Skip `0002_cleanup_legacy_checkout.sql` unless the database actually has the old checkout columns it removes.

## Clean the existing database

If you already created the database using the old checkout schema, run `migrations/0002_cleanup_legacy_checkout.sql` once in its SQL console. This removes the obsolete offer table and fields while preserving order references, phone numbers, statuses, and totals.

## Record an order outcome

Every checkout creates a `pending` order and a VIZORA reference in the WhatsApp message. After you complete the order, update its status in D1, replacing the reference:

```sql
UPDATE orders SET status = 'completed' WHERE id = 'VZ-ORDER-REFERENCE';
```

If the customer cancels:

```sql
UPDATE orders SET status = 'cancelled' WHERE id = 'VZ-ORDER-REFERENCE';
```

Name and delivery address are sent to VIZORA in the WhatsApp message and are not stored in D1. The verified email is stored with the order.
