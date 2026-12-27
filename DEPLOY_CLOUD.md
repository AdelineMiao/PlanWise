# PlanWise Cloud Accounts — deployment guide

This branch upgrades the React + Express demo to Supabase email authentication,
per-account cloud calendars and journals, server-owned membership, and Stripe
Checkout/webhook synchronization. It intentionally does not auto-deploy or migrate
the old browser demo's passwords or membership flags.

## 1. Create and configure Supabase

1. Create a Supabase project at https://supabase.com/dashboard.
2. In SQL Editor, run the complete `supabase/001_cloud_accounts.sql` migration.
3. In Authentication > URL Configuration, set Site URL to your actual HTTPS
   frontend URL. Add the same origin plus `/smart-event-entry` and
   `/reset-password` to Redirect URLs. For local testing add localhost URLs
   explicitly.
4. Keep email confirmation enabled for public signup. Configure an SMTP
   provider appropriate for real users; the built-in email service is for
   testing and has limits.
5. Get the project URL, publishable key (legacy anon key also supported), and
   a server-only secret key (legacy service_role key also supported).

## 2. Render environment variables

Use the **new branch** `feature/cloud-accounts-and-secure-billing` for a separate
staging frontend and backend first, or merge only after staging passes. Avoid
deploying the old frontend against the new backend.

Frontend Static Site (root `client`, build `npm ci && npm run build`,
publish `build`, Rewrite `/*` to `/index.html`):

- `REACT_APP_API_BASE_URL=https://YOUR-BACKEND.onrender.com/api`
- `REACT_APP_SUPABASE_URL=https://YOUR-PROJECT.supabase.co`
- `REACT_APP_SUPABASE_PUBLISHABLE_KEY`: publishable key only.

Backend Web Service (root `server`, build `npm ci`, start `npm start`;
Node 22 or newer supported):

- `CLIENT_URL=https://YOUR-FRONTEND.onrender.com` (no trailing slash)
- `SUPABASE_URL`: same project URL
- `SUPABASE_PUBLISHABLE_KEY`: same publishable key
- `SUPABASE_SECRET_KEY`: server-only secret key
- Existing AI provider/base URL/model/API key
- `AI_DAILY_USER_LIMIT=30` (per account per UTC day)
- Existing **test** `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID_MONTHLY`,
  `STRIPE_PRICE_ID_LIFETIME`
- `STRIPE_WEBHOOK_SECRET`: secret of the new test webhook endpoint
- `ALLOW_LIVE_PAYMENTS=false`

Never place database secret/service-role keys, AI keys, Stripe secret keys,
or webhook secrets in frontend variables, source control, or chat.
Check `GET /api/health` for cloud and billing configuration flags. A true
configuration flag is not proof that the database migration is installed.

## 3. Stripe test webhook

In Stripe Workbench / Webhooks (test mode), create a **snapshot** webhook
endpoint pointing to `https://YOUR-BACKEND.onrender.com/api/stripe/webhook`.
Subscribe to:

- checkout.session.completed
- checkout.session.async_payment_succeeded
- customer.subscription.created
- customer.subscription.updated
- customer.subscription.deleted
- customer.subscription.paused
- customer.subscription.resumed
- invoice.paid
- invoice.payment_failed
- charge.refunded
- charge.dispute.created
- charge.dispute.closed

Copy its signing secret directly into backend environment configuration.
Use standard Stripe Checkout for the demo (Managed Payments disabled unless
properly configured). Checkout is deliberately unavailable without the
webhook secret, and live checkout is blocked unless explicitly enabled.

## 4. Acceptance checks (staging, test mode only)

- Register two distinct email accounts, confirm each and sign in. Both start Basic.
- Add a calendar entry and journal entry on one account. Sign out, open a clean
  browser, and sign in to the same account. Entries should sync. Other accounts
  should not see them. A connected device refreshes on focus or within 20 seconds.
- Select Premium/Lifetime, cancel Checkout, and sign in again: membership stays Basic.
- Pay in Stripe **test mode**, return to the success URL, and confirm membership is
  updated only on the paying account. Check Stripe webhook delivery and Supabase
  `planwise_entitlements` records.
- Sign in as a different account and confirm Basic; verify that Today Plan is
  rejected at the API without entitlement. Verify a Premium user with zero journal days can complete the planning conversation and generate a plan. Apply `supabase/006_planning_profile.sql` first; verify profile ownership, edit and deletion.
- Send a test cancellation or full refund: membership should revert if there are
  no other active entitlements. Duplicate webhook deliveries upsert the same
  entitlement rather than creating another one.
- Check browser Network/Console, Render logs, and Supabase RLS security advisor.
  Verify unauthenticated requests receive 401 and direct writes to billing/usage
  tables from a publishable-key client are denied.
- Test AI quota with a small configured limit and restore it afterwards.

The old localStorage users, passwords, and test memberships are intentionally
not migrated. Old event/journal browser keys remain untouched; export valuable
legacy data before switching branches. Cloud storage is now server-backed,
with per-record updates/deletes; simultaneous same-day journal edits are
last-write-wins. Users should not put highly sensitive information into the AI
assistant; the scheduling provider receives the supplied tasks/calendar context.

## 5. Before real commercial launch

This remains a test-mode implementation until the real Supabase and Stripe
integration is tested. Add a privacy policy, account deletion/export workflow,
Stripe customer self-service subscription management, abuse monitoring and
provider spending caps, production SMTP, billing reconciliation and operational
alerts, and a production security/tax/compliance review before enabling live
payments. The present test-mode flow intentionally blocks purchasing another
plan while an existing active membership exists. There is no automatic
migration or live billing activation.

## Local checks

`cd server && npm ci && npm test`

`cd client && npm ci && npm run build`

The unit tests use mocked Stripe and persistence; they do not charge a card or
prove that your external Supabase/Stripe configuration is ready.

### Habit streaks (v2.9)
Before deploying the habit update, run `supabase/007_habit_streaks.sql` in the
existing Supabase project's SQL Editor. It adds two account-isolated tables
without modifying existing events, journal entries, profiles, or billing.
The calendar still loads if this migration has not been applied; habit data
will show a retryable error. Sign in with two test accounts and confirm that
each can see only its own habits/check-ins. Check that scheduling a habit
does not count as completing it and that archived habits retain their history.
