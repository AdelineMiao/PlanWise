# PlanWise Daily Journal — Oura integration
Branch: `feature/oura-journal`; based on `feature/calendar-drag-resize`.

## What's included
- Read-only OAuth 2.0 authorization for the Oura `daily` scope only.
- Daily Sleep, Readiness and Activity scores; steps; main overnight sleep
  duration, lowest sleeping heart rate and average overnight HRV.
- Live Oura requests when Journal opens, on selected-date changes, on focus
  after 15 minutes, every 15 minutes while visible, and using Sync now.
  This is not a background job or a health-data warehouse. Oura must first
  receive ring measurements through its own app. Missing metrics stay blank.
- Seven/30-day trend charts, date navigation, existing journal history, mood,
  energy, calendar snapshot and optional AI text check-in.
- AI check-in processes only text the user explicitly submits. The generated
  entry is editable and requires a separate save. No Oura measurements or
  automatically imported health information are submitted to AI or persisted
  with journal entries. Calendar counts are planned events, not completed tasks.

## Setup (staging first)
1. Apply the existing migrations 001–004 if not already installed.
   In the same Supabase project, run `supabase/005_oura_journal.sql`.
   This creates a private, service-role-only token table with account deletion
   cascade. It does not alter the existing event/journal tables.
2. Open https://cloud.ouraring.com/docs/ and register PlanWise under My
   Applications on Oura's developer portal. Set the real frontend website URL.
   Register this exact callback URI (replace the origin with your backend):
   
   `https://YOUR-BACKEND.onrender.com/api/oura/callback`

   For local development, if allowed by your registered application:
   `http://localhost:4000/api/oura/callback`.
3. Add these private environment variables to the **backend only** (e.g., Render):
   - `OURA_CLIENT_ID`
   - `OURA_CLIENT_SECRET`
   - `OURA_REDIRECT_URI` (exact registered callback)
   - `OURA_TOKEN_ENCRYPTION_KEY`: generate a stable 32-byte key using
     `openssl rand -base64 32`. Never put it in Git, frontend variables or chat.
   Preserve the existing Supabase, AI, Stripe and CLIENT_URL variables.
   Do not rotate the encryption key without a migration or reconnect plan.
4. Deploy **both** frontend and backend from this branch to staging, preserving
   your existing React SPA rewrite and backend CORS configuration. Open Journal
   while signed in, select Connect Oura, review permission and complete Oura
   authorization. The browser returns to the Journal after consent.
5. Confirm that the AI provider and model are configured if you want AI check-in.
   The OpenAI integration uses the existing structured Responses path; DeepSeek
   check-in uses its chat-completions JSON response path. Journal remains usable
   without AI.

## Acceptance checks
- Missing variables / missing data: no fabricated metrics, meaningful empty
  state, Journal manual entry still works.
- Account A connects; account B remains disconnected. Replaying the authorization
  state or completing it as a different user is rejected.
- Verify actual scores, steps, sleep and HRV with the Oura app for the same date
  and check 7/30-day trends. No overnight session means duration/HRV/HR are blank.
- Verify token renewal, manual sync, multiple tabs, Oura access revoked, and
  disconnected status. Disconnect removes stored tokens and attempts Oura's
  revocation endpoint; if revocation cannot be confirmed, remove PlanWise in the
  Oura account's connected applications.
- Check existing past journal editing, mood, calendar snapshot, and Today Plan.
- AI conversation: approve an editable draft; verify Oura data is not in AI
  requests or the saved journal, and an AI failure does not erase the text.
- Mobile and desktop screen sizes; all controls must be reachable.

## Security and rollout
- Authorization state is random, hashed, expires in 10 minutes, scoped to the
  signed-in account, and single-use. OAuth exchange is backend-only.
- Server encrypts credentials with AES-256-GCM and binds them to user ID.
  Database grants deny direct client access. A database lease serializes refresh
  operations because Oura refresh tokens are single-use.
- Oura responses are no-store; measurements are transient in page memory.
  Disconnect removes the stored credentials rather than keeping imported data.
- Initial Oura API applications are limited to 10 users until approved.
  Review Oura's API agreement, branding guidelines and privacy requirements,
  configure your privacy notice, account/subscription deletion and provider
  review before expanding to public users. Do not send Oura data to AI models
  or use it for training. No medical interpretation or automatic calendar
  changes based on health metrics in this release.
- Do not deploy public production until you have tested a real OAuth round trip
  and confirmed cloud database grants and provider application approval.

Official docs:
- https://cloud.ouraring.com/docs/
- https://cloud.ouraring.com/docs/authentication
- https://cloud.ouraring.com/v2/docs
- https://cloud.ouraring.com/legal/api-agreement

## Public legal pages for the Oura Application
Once the frontend has deployed this revision, open both URLs in an incognito
window and check that no login is required:
- Privacy Policy: https://planwise-v2.onrender.com/privacy
- Terms of Service: https://planwise-v2.onrender.com/terms

The pages use the owner-approved public support email. Review these drafts for
the actual operating entity, jurisdiction, vendor retention and billing terms
before public launch. The signup checkbox stores the published version and
client-provided acceptance timestamp as account metadata; this is not an
immutable legal audit record. Existing users are not forced to reaccept.

Operator checklist:
- Monitor the published support mailbox. Verify identity before processing
  account/privacy requests; never request passwords or authentication tokens.
- For an Oura data deletion request, stop access and delete the connection
  credentials immediately where possible and within the 72-hour deadline.
  Measurements are not stored in the application database; verify that provider
  logs/backups do not contain them and handle any retained copies appropriately.
- Handle account closure and applicable subscription termination promptly,
  including Oura disconnection/deletion and separate Stripe cancellation where
  relevant. The current application has no self-service account-deletion UI.
- Review applicable privacy and health-data laws, security incident procedures,
  provider agreements, retention and location requirements, and Oura production
  review. The page drafts do not establish legal compliance by themselves.
