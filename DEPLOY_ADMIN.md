# PlanWise Owner Admin Dashboard

This branch adds a read-only owner dashboard to the cloud-account version of PlanWise. It does not activate live charges or modify existing membership entitlements.

## 1. Database migration

In the SAME Supabase project already used by the V2 frontend and backend, open SQL Editor > New query. Copy the entire `supabase/002_owner_admin_dashboard.sql` file, then Run. The preceding 001 migration must already be installed. This migration adds daily activity metadata and service-role-only analytics functions. It does not delete existing accounts or data; it can be rerun safely.

## 2. Set the owner UUID (server only)

Register/sign in to PlanWise with your own account. In Supabase Dashboard > Authentication > Users, find that account by its email and copy its User UID (UUID), not the email, project ID, or API key.

In Render, open the PlanWise BACKEND Web Service > Environment and add:

`PLANWISE_ADMIN_USER_ID=<your account UUID>`

Do not put this in the frontend variables. Only the exact verified Supabase user with that UUID can read the owner endpoints. Missing or invalid configuration denies all access. Use a strong unique account password, secure your email, and sign out on shared devices. Do not share tokens or server credentials.

## 3. Deploy

Recommended: test both frontend and backend against the same `feature/owner-admin-dashboard` branch, after applying the migration and setting the owner UUID. Keep the existing V2 deployment intact until staging passes. Alternatively, merge the admin branch into `feature/cloud-accounts-and-secure-billing` after configuration, then redeploy both services. The frontend is the existing React static site with the existing /* -> /index.html rewrite. No new Stripe webhook is needed. Do not alter the existing frontend API base or Supabase settings.

After deployment, sign in to the frontend as the owner. An Admin button appears in the calendar header. Open `/admin` on the frontend domain (for the existing V2 domain, https://planwise-v2.onrender.com/admin). An unauthenticated visitor is sent to login; a different signed-in account receives Access restricted. Server APIs return 401/403 before querying data.

## 4. What the dashboard counts

- Overview: total registrations and verified accounts, new signups, unique daily / 7-day / 30-day active accounts, current-mode Basic/Premium/Lifetime entitlements, and AI quota-counted requests; 7/30-day trends.
- Users: search by email, name or UUID; filter by current membership; sort by registration date, recent activity or AI usage.
- Activity: an authenticated account opening/using the app or consuming an AI request quota is counted once per UTC day. Existing AI history is included, but prior app openings were not tracked. Counts are not page views or session durations.
- Payments: Stripe PaymentIntents and subscription invoices linked to PlanWise cloud entitlements, verified against the expected application, user UUID, plan and test/live mode. The table is paginated by billing source, and fetches up to 20 recent invoices per subscription. Canceled/abandoned checkout sessions and older local browser-demo transactions are not imported. Refund details for subscription invoices and complete transaction history remain in Stripe. A failed Stripe read is flagged rather than replaced by invented amounts. Test-mode payments are NOT real revenue.
- AI Usage: quota counts per account and by date. These include requests admitted to the quota even if a model call fails or falls back; they are not provider tokens, successful completions, or provider costs.

The dashboard never returns password hashes, auth tokens, full card numbers, journal text, or calendar contents. It has no edit/delete/refund controls.

## 5. Acceptance checks

1. Owner can access overview, users, payments and AI usage. Ordinary user and anonymous requests fail, even when directly requesting API endpoints.
2. Register a second test account, open the calendar, and verify it appears in Users and activity after Refresh data. Make an AI request and confirm usage counts update.
3. Complete a Stripe TEST checkout on that second account: verify membership and Stripe payment record. Compare the amounts with Stripe Dashboard. Canceling a checkout must not create a membership. Verify refunds/cancellations still change entitlement appropriately.
4. Verify ordinary authenticated and anonymous clients cannot call the three admin database functions or read/write the activity table using the publishable key.
5. Inspect Render logs and live data. Local automated tests mock Stripe/auth; local PostgreSQL migration checks do not prove live Supabase/Stripe connectivity.

Run local checks: `cd server && npm test`; `cd client && npm run build`.
