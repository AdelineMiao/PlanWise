# PlanWise Changelog

A source-based history of PlanWise, from the first prototype to the current calendar, journal and planning experience.

## Audit coverage

- Repository: AdelineMiao/PlanWise.
- Snapshot: `feature/oura-journal` at `784739d932cf351e0946f7b11d02ba3c5ce1c3fb` (before this changelog was added).
- **109 unique historical commits** across 9 visible branches: 106 in the current product branch ancestry and 3 unique commits in a separate QA tooling branch.
- Milestone dates use UTC+8 (Asia/Shanghai); the commit index records exact GitHub commit timestamps in UTC. These dates are development milestones, not verified production deployment dates. No version numbers or official release tags are inferred.
- Several commits that belong to the same feature are grouped into one product update. All audited commits remain individually listed below; sensitive file contents and credentials are not included.

## Product updates

### 2026-12-27 — Conversational journal and goal-based Today Plan

Personalized planning can start on day one, without seven days of manual logging.

- **Added:** Journal conversations automatically save the user's own words and extract stated details after each message; direct notes remain available without AI.
- **Added:** First-use goal conversation collects priorities, real deadlines and routine preferences; users can edit or delete their saved profile.
- **Improved:** Premium and Lifetime users can generate optional plans from day one, based on goals, independent journal history and the calendar, then select tasks to add.
- **Added:** Optional Oura Workout and Stress data and a separate, user-requested seven-day context panel for comparing recent measurements.
- **Note:** Neither raw nor derived Oura context is passed to the AI model or used to change the calendar automatically.

Source: 1 commit(s); see the commit index below.

### 2026-12-27 — Oura authorization and sync reliability

Improved how PlanWise verifies authorization and begins synchronization.

- **Fixed:** Checks actual access to Oura's daily data endpoints instead of relying on a single token scope string.
- **Fixed:** Triggers initial synchronization after the OAuth connection is complete.
- **Improved:** Missing supplemental sleep data no longer blocks available daily scores; added regression tests.

Source: 1 commit(s); see the commit index below.

### 2026-12-27 — Public privacy policy and terms

Clearer information about account, AI and integration data handling.

- **Added:** Public Privacy Policy and Terms of Service pages and consent links at sign-up.
- **Improved:** Explained optional Oura permissions, disconnection, data handling, AI use and support options.
- **Note:** Published legal drafts require operator review; the change is not a certification of legal compliance.

Source: 1 commit(s); see the commit index below.

### 2026-12-27 — Oura connection and wellness journal

Daily Journal combines personal reflections with optional wearable data.

- **Added:** Read-only Oura OAuth connection and disconnection with protected authorization credentials.
- **Added:** Sleep, readiness, activity, steps and available overnight heart metrics, with date selection and 7-/30-day trends.
- **Added:** Conversational check-in, optional editable journal drafts and calendar snapshot.
- **Note:** Imported Oura measurements are not sent to AI models or persisted as a health history in the journal.

Source: 1 commit(s); see the commit index below.

### 2026-12-27 — Move and resize events directly

Calendar editing becomes faster without giving up conflict awareness.

- **Added:** Drag an event to change its day or start time, or resize its edges to change duration in 15-minute increments.
- **Added:** Live time/duration previews, conflict review and an accessible Edit time alternative.
- **Improved:** Cloud-side conflict checks, explicit overlap confirmation, stale-edit protection and refreshed conflict indicators.
- **Note:** Existing event content and categories are preserved. Confirmed overlaps do not automatically move other events.

Source: 1 commit(s); see the commit index below.

### 2026-12-27 — Custom categories and automatic organization

Users can organize their calendars around their own actual routines.

- **Added:** Create, edit and delete personal categories, choose colors, filter visibility and reassign events.
- **Added:** AI automatically suggests reusable existing or new categories when planning events, with limited rule-based fallback.
- **Improved:** Category colors extend across the calendar and upcoming events. An event's category is independent of its type, priority and conflict state.
- **Improved:** Deleting a category preserves its events in Uncategorized; account isolation and duplicate prevention are tested.

Source: 10 commit(s); see the commit index below.

### 2026-12-27 — New calendar workspace

A redesigned calendar with better navigation, event placement and assistant access.

- **Added:** Responsive workspace with a mini calendar, upcoming events, display filters and a collapsible AI assistant.
- **Improved:** Month, week and day views; 24-hour positioning, current-time indicator, overlapping event columns and midnight splitting.
- **Added:** Manual event creation, event detail and confirmed deletion; calendar statistics and suggested assistant prompts.
- **Improved:** Calendar navigation to newly scheduled items and layout/interaction tests.

Source: 8 commit(s); see the commit index below.

### 2026-12-27 — QA account generation tools [Internal / separate branch]

A separate developer-only testing branch for validating the free and paid account flows.

- **Added:** A repeatable 20-account QA seeder covering Basic, monthly Premium and Lifetime test memberships.
- **Improved:** Dry-run preview, test-mode safeguards and idempotent retry behavior; mock tests and usage documentation.
- **Note:** This is internal testing tooling on a separate branch, not a public signup feature or evidence of real users or revenue.

Source: 3 commit(s); see the commit index below.

### 2026-12-27 — Owner-only administration dashboard

Account, membership and usage visibility for the authorized owner.

- **Added:** Read-only owner dashboard with registration, active-user, membership, payments and AI usage views.
- **Added:** Search, filters and 7/30-day trend views; verified billing records and separately identifiable test activity.
- **Improved:** Server-side owner authorization and permission tests; ordinary accounts cannot access administration data.
- **Note:** AI usage counts quota-admitted requests, not tokens or provider costs. No editable billing or user-management controls were added.

Source: 12 commit(s); see the commit index below.

### 2026-12-26 — Cloud accounts and verified membership

The web application moves from browser-local demo data to authenticated, account-scoped cloud storage.

- **Added:** Supabase email authentication, registration, sign-in, password reset and per-account calendar/journal persistence.
- **Improved:** Cloud database access controls isolate user data. Legacy demo identities and entitlements are not automatically migrated.
- **Added:** Server-verified membership, Stripe Checkout and webhook handling for subscriptions, one-time payments, cancellation and refunds.
- **Improved:** Per-account AI request quotas, secure deployment configuration, dependency lockfiles and billing tests.
- **Fixed:** Resolved an anonymous homepage crash when membership data had not loaded.

Source: 28 commit(s); see the commit index below.

### 2026-09-28 — More reliable natural-language scheduling

Better parsing for real requests in Chinese and English.

- **Fixed:** Improved multi-event Chinese parsing, concise event titles, interview/resume task extraction and Chinese duration precedence.
- **Improved:** Refined English fallback titles and AI diagnostics.
- **Improved:** Deadline tasks are scheduled backward from their cutoff, and assistant summaries appear in chronological order.

Source: 6 commit(s); see the commit index below.

### 2026-09-28 — Configurable AI provider

PlanWise gains support for DeepSeek alongside its OpenAI-based workflow.

- **Added:** DeepSeek support and configurable AI provider, model and base URL.
- **Improved:** Provider-specific diagnostics and configuration documentation.

Source: 3 commit(s); see the commit index below.

### 2026-09-28 — Resizable calendar and assistant workspace

Calendar navigation and conversation come together in a more flexible split view.

- **Improved:** Rebuilt the calendar and conversational assistant as a resizable split workspace.
- **Improved:** Updated calendar and chat styling for a clearer day-to-day planning workflow.

Source: 2 commit(s); see the commit index below.

### 2026-09-27 – 2026-09-28 — Cleaner configuration and calendar dates

A more focused product with a cleaner development setup.

- **Improved:** Documented the AI service architecture and reproducible setup; added environment configuration examples and declared Tailwind dependencies.
- **Improved:** Hardened source-control hygiene and kept sensitive configuration outside normal application code.
- **Fixed:** Journal and Today Plan use the local calendar date instead of a UTC date.
- **Removed:** Retired legacy, separate scheduling, group-availability and habit-recommendation screens in favor of the unified workflow.

Source: 13 commit(s); see the commit index below.

### 2026-09-27 — AI calendar, Daily Journal and Today Plan

PlanWise is refocused on a single assistant and a journal-informed planning loop.

- **Added:** Natural-language task and appointment extraction, flexible scheduling, deadlines, travel blocks and conflict visibility.
- **Added:** Daily Journal with mood, energy, completed work, unfinished work and tomorrow's focus.
- **Added:** The first Today Plan experience, originally unlocked after seven distinct journal days.
- **Improved:** Moved AI requests behind the backend and simplified navigation to Calendar, Daily Journal and Today Plan.
- **Added:** Basic, Premium and Lifetime membership presentation, Stripe Checkout and payment confirmation pages.

Source: 11 commit(s); see the commit index below.

### 2025-12-08 — First full application prototype

The React and Express application takes shape.

- **Added:** React client and Express server project files for natural-language event entry and scheduling.
- **Added:** Early task scheduling, group availability, habit recommendations and account/payment interfaces described in the project documentation.
- **Note:** This was a prototype, not the current cloud-account product.

Source: 2 commit(s); see the commit index below.

### 2025-04-29 — Project foundation

PlanWise begins as a schedule-management project.

- **Added:** Initial repository, license and README.
- **Added:** Node.js project dependencies and the first server implementation.

Source: 6 commit(s); see the commit index below.

## Complete commit index

| Commit | UTC time | Milestone | Original subject |
|---|---|---|---|
| `784739d` | 2026-12-26 19:17:36 | Conversational journal and goal-based Today Plan | Add conversational journal, goal-based Today Plan and optional Oura workout/stress context |
| `f0b6d26` | 2026-12-26 18:56:19 | Oura authorization and sync reliability | Fix Oura OAuth permission verification and first journal sync |
| `3891d4f` | 2026-12-26 18:38:35 | Public privacy policy and terms | Add public privacy policy, terms and legal consent links |
| `e527009` | 2026-12-26 18:25:39 | Oura connection and wellness journal | Add privacy-first Oura OAuth and conversational Daily Journal |
| `927885f` | 2026-12-26 18:06:26 | Move and resize events directly | Add calendar drag, resize, and cloud conflict-aware time editing |
| `734dcfc` | 2026-12-26 17:49:39 | Custom categories and automatic organization | Custom AI categories: CUSTOM_CATEGORIES.md |
| `b70e465` | 2026-12-26 17:49:38 | Custom categories and automatic organization | Custom AI categories: client/src/components/Features/CalendarWorkspace.test.js |
| `a57e193` | 2026-12-26 17:49:37 | Custom categories and automatic organization | Custom AI categories: server/test/categories.test.js |
| `b201c0b` | 2026-12-26 17:49:36 | Custom categories and automatic organization | Custom AI categories: client/src/components/Features/CalendarWorkspace.css |
| `21006cc` | 2026-12-26 17:49:35 | Custom categories and automatic organization | Custom AI categories: client/src/components/Features/CalendarWorkspace.js |
| `067b0bd` | 2026-12-26 17:49:34 | Custom categories and automatic organization | Custom AI categories: client/src/components/Features/SmartEventEntry.js |
| `80fd130` | 2026-12-26 17:49:32 | Custom categories and automatic organization | Custom AI categories: client/src/Services/supabase.js |
| `5f0e173` | 2026-12-26 17:49:31 | Custom categories and automatic organization | Custom AI categories: server/server.js |
| `ab1e41a` | 2026-12-26 17:49:30 | Custom categories and automatic organization | Custom AI categories: server/categories.js |
| `1286bf9` | 2026-12-26 17:49:28 | Custom categories and automatic organization | Custom AI categories: supabase/003_custom_categories.sql |
| `5298f22` | 2026-12-26 17:33:37 | New calendar workspace | Calendar workspace redesign: CALENDAR_REDESIGN.md |
| `fca2373` | 2026-12-26 17:33:36 | New calendar workspace | Calendar workspace redesign: client/src/components/Features/CalendarWorkspace.test.js |
| `ef61dcb` | 2026-12-26 17:33:34 | New calendar workspace | Calendar workspace redesign: client/src/components/Features/calendarMath.test.js |
| `68c688d` | 2026-12-26 17:33:33 | New calendar workspace | Calendar workspace redesign: client/src/components/Features/SmartEventEntryHeader.js |
| `4ce4325` | 2026-12-26 17:33:32 | New calendar workspace | Calendar workspace redesign: client/src/components/Features/SmartEventEntry.js |
| `7fbb06c` | 2026-12-26 17:33:31 | New calendar workspace | Calendar workspace redesign: client/src/components/Features/CalendarWorkspace.css |
| `6fd5848` | 2026-12-26 17:33:30 | New calendar workspace | Calendar workspace redesign: client/src/components/Features/CalendarWorkspace.js |
| `c809c4c` | 2026-12-26 17:33:29 | New calendar workspace | Calendar workspace redesign: client/src/components/Features/calendarMath.js |
| `2e2fa04` | 2026-12-26 17:13:48 | QA account generation tools | Add QA test account generator: TEST_ACCOUNTS.md |
| `1c0f8c3` | 2026-12-26 17:13:46 | QA account generation tools | Add QA test account generator: server/test/seed-test-accounts.test.js |
| `1d6457a` | 2026-12-26 17:13:45 | QA account generation tools | Add QA test account generator: server/scripts/seed-test-accounts.js |
| `34ea3ac` | 2026-12-26 16:03:02 | Owner-only administration dashboard | Admin dashboard: DEPLOY_ADMIN.md |
| `be034cf` | 2026-12-26 16:03:01 | Owner-only administration dashboard | Admin dashboard: server/test/admin.test.js |
| `a695fcc` | 2026-12-26 16:03:00 | Owner-only administration dashboard | Admin dashboard: client/src/components/Features/SmartEventEntryHeader.js |
| `34a89c5` | 2026-12-26 16:02:59 | Owner-only administration dashboard | Admin dashboard: client/src/components/Features/SmartEventEntry.js |
| `a731b7a` | 2026-12-26 16:02:58 | Owner-only administration dashboard | Admin dashboard: client/src/Services/openAIservice.js |
| `26e25e9` | 2026-12-26 16:02:57 | Owner-only administration dashboard | Admin dashboard: client/src/App.js |
| `51e9586` | 2026-12-26 16:02:56 | Owner-only administration dashboard | Admin dashboard: client/src/components/Admin/AdminDashboard.css |
| `15e4e99` | 2026-12-26 16:02:54 | Owner-only administration dashboard | Admin dashboard: client/src/components/Admin/AdminDashboard.js |
| `34aeb34` | 2026-12-26 16:02:53 | Owner-only administration dashboard | Admin dashboard: supabase/002_owner_admin_dashboard.sql |
| `d1c8d3a` | 2026-12-26 16:02:52 | Owner-only administration dashboard | Admin dashboard: server/.env.example |
| `7d53982` | 2026-12-26 16:02:51 | Owner-only administration dashboard | Admin dashboard: server/server.js |
| `a98f7b9` | 2026-12-26 16:02:49 | Owner-only administration dashboard | Admin dashboard: server/admin.js |
| `706fe86` | 2026-12-26 15:36:50 | Cloud accounts and verified membership | Fix anonymous homepage crash when no entitlement is loaded |
| `609b251` | 2026-12-26 14:34:13 | Cloud accounts and verified membership | Cloud accounts: server/package-lock.json |
| `9f2fb83` | 2026-12-26 14:34:11 | Cloud accounts and verified membership | Cloud accounts: client/package-lock.json |
| `fccd52d` | 2026-12-26 14:34:10 | Cloud accounts and verified membership | Cloud accounts: README.md |
| `bc43cbc` | 2026-12-26 14:34:09 | Cloud accounts and verified membership | Cloud accounts: DEPLOY_CLOUD.md |
| `872e84c` | 2026-12-26 14:34:08 | Cloud accounts and verified membership | Cloud accounts: client/src/components/Features/TodayPlan.js |
| `2c6a0cc` | 2026-12-26 14:34:07 | Cloud accounts and verified membership | Cloud accounts: client/src/components/Features/DailyJournal.js |
| `e62a138` | 2026-12-26 14:34:05 | Cloud accounts and verified membership | Cloud accounts: client/src/components/Features/SmartEventEntryHeader.js |
| `840ad35` | 2026-12-26 14:34:04 | Cloud accounts and verified membership | Cloud accounts: client/src/components/Features/SmartEventEntry.js |
| `469757d` | 2026-12-26 14:34:03 | Cloud accounts and verified membership | Cloud accounts: client/src/components/HomePage.js |
| `cb79c7f` | 2026-12-26 14:34:02 | Cloud accounts and verified membership | Cloud accounts: client/src/components/Payment/PaymentSuccess.js |
| `8b9f295` | 2026-12-26 14:34:01 | Cloud accounts and verified membership | Cloud accounts: client/src/components/Payment/PaymentPage.js |
| `2071e56` | 2026-12-26 14:33:59 | Cloud accounts and verified membership | Cloud accounts: client/src/components/Auth/MembershipSelection.js |
| `6260f14` | 2026-12-26 14:33:58 | Cloud accounts and verified membership | Cloud accounts: client/src/components/Auth/ResetPassword.js |
| `c5aa0d3` | 2026-12-26 14:33:57 | Cloud accounts and verified membership | Cloud accounts: client/src/components/Auth/CreateAccount.js |
| `0225230` | 2026-12-26 14:33:56 | Cloud accounts and verified membership | Cloud accounts: client/src/components/Auth/Login.js |
| `12bb7f9` | 2026-12-26 14:33:55 | Cloud accounts and verified membership | Cloud accounts: client/src/Services/openAIservice.js |
| `386bbe6` | 2026-12-26 14:33:54 | Cloud accounts and verified membership | Cloud accounts: client/src/Services/supabase.js |
| `a2ecabb` | 2026-12-26 14:33:53 | Cloud accounts and verified membership | Cloud accounts: client/src/App.js |
| `46569ad` | 2026-12-26 14:33:52 | Cloud accounts and verified membership | Cloud accounts: client/package.json |
| `eb3907b` | 2026-12-26 14:33:51 | Cloud accounts and verified membership | Cloud accounts: client/.env.example |
| `a51e107` | 2026-12-26 14:33:50 | Cloud accounts and verified membership | Cloud accounts: server/.env.example |
| `6fbdc01` | 2026-12-26 14:33:49 | Cloud accounts and verified membership | Cloud accounts: server/package.json |
| `9186378` | 2026-12-26 14:33:48 | Cloud accounts and verified membership | Cloud accounts: server/server.js |
| `1f8116c` | 2026-12-26 14:33:46 | Cloud accounts and verified membership | Cloud accounts: server/test/billing.test.js |
| `f39032f` | 2026-12-26 14:33:45 | Cloud accounts and verified membership | Cloud accounts: server/billing.js |
| `2b59182` | 2026-12-26 14:33:45 | Cloud accounts and verified membership | Cloud accounts: server/cloud.js |
| `764bc7c` | 2026-12-26 14:33:43 | Cloud accounts and verified membership | Cloud accounts: supabase/001_cloud_accounts.sql |
| `34028f4` | 2026-09-27 17:44:29 | More reliable natural-language scheduling | Sort assistant schedule summaries chronologically |
| `36a266b` | 2026-09-27 17:44:08 | More reliable natural-language scheduling | Schedule deadline tasks backward from their cutoff |
| `e9005f6` | 2026-09-27 17:36:32 | Configurable AI provider | Fix AI diagnostic for DeepSeek provider |
| `01075a3` | 2026-09-27 17:26:02 | Configurable AI provider | Document DeepSeek AI configuration |
| `dea12d8` | 2026-09-27 17:25:56 | Configurable AI provider | Support DeepSeek and configurable AI provider |
| `07eab3d` | 2026-09-27 16:44:16 | More reliable natural-language scheduling | Improve English fallback titles and add AI diagnostics |
| `21f77f7` | 2026-09-27 16:36:18 | More reliable natural-language scheduling | Fix Chinese duration precedence |
| `1839e5c` | 2026-09-27 16:35:48 | Resizable calendar and assistant workspace | Style resizable Apple-like calendar and ChatGPT-like assistant |
| `756061a` | 2026-09-27 16:35:01 | Resizable calendar and assistant workspace | Redesign calendar and assistant as resizable split view |
| `0a0e4d8` | 2026-09-27 16:34:12 | More reliable natural-language scheduling | Tighten fallback title extraction for interview and resume tasks |
| `61558c7` | 2026-09-27 16:33:32 | More reliable natural-language scheduling | Fix multi-event Chinese parsing and concise calendar titles |
| `89c855c` | 2026-09-27 16:19:42 | Cleaner configuration and calendar dates | Remove legacy feature links from navbar |
| `5ef6927` | 2026-09-27 15:39:04 | Cleaner configuration and calendar dates | Remove legacy feature HabitRecommendations.js |
| `f0be85d` | 2026-09-27 15:39:02 | Cleaner configuration and calendar dates | Remove legacy feature GroupAvailability.js |
| `bd68e0a` | 2026-09-27 15:39:00 | Cleaner configuration and calendar dates | Remove legacy feature AutoTaskScheduler.js |
| `70eec78` | 2026-09-27 15:38:44 | Cleaner configuration and calendar dates | Use local calendar date for Today Plan |
| `8fa6517` | 2026-09-27 15:38:41 | Cleaner configuration and calendar dates | Use local calendar date for journal entries |
| `cc30c45` | 2026-09-27 15:37:59 | Cleaner configuration and calendar dates | Remove committed server environment file |
| `23a5c7f` | 2026-09-27 15:37:57 | Cleaner configuration and calendar dates | Remove committed client environment file |
| `584a2f9` | 2026-09-27 15:37:46 | Cleaner configuration and calendar dates | Document AI calendar assistant architecture and setup |
| `fa67cf4` | 2026-09-27 15:37:44 | Cleaner configuration and calendar dates | Add server environment example |
| `61f1a24` | 2026-09-27 15:37:42 | Cleaner configuration and calendar dates | Add client environment example |
| `a473d8e` | 2026-09-27 15:37:40 | Cleaner configuration and calendar dates | Ignore secrets build artifacts and OS files |
| `941f31b` | 2026-09-27 15:37:38 | Cleaner configuration and calendar dates | Declare Tailwind dependency for reproducible client setup |
| `2240c5e` | 2026-09-27 15:36:31 | AI calendar, Daily Journal and Today Plan | Add checkout success route and clean app routing |
| `9b8c579` | 2026-09-27 15:36:29 | AI calendar, Daily Journal and Today Plan | Refocus landing page on AI calendar and journal |
| `17184f3` | 2026-09-27 15:36:26 | AI calendar, Daily Journal and Today Plan | Align membership plans with journal and Today Plan |
| `eb2c710` | 2026-09-27 15:36:24 | AI calendar, Daily Journal and Today Plan | Connect payment UI to Stripe Checkout |
| `b5aa91e` | 2026-09-27 15:36:22 | AI calendar, Daily Journal and Today Plan | Add Stripe checkout verification page |
| `6a91769` | 2026-09-27 15:35:23 | AI calendar, Daily Journal and Today Plan | Rebuild app shell as AI calendar assistant |
| `3c8fd90` | 2026-09-27 15:35:21 | AI calendar, Daily Journal and Today Plan | Simplify navigation to calendar journal and today plan |
| `54cc6a0` | 2026-09-27 15:34:23 | AI calendar, Daily Journal and Today Plan | Add personalized Today Plan experience |
| `66434ce` | 2026-09-27 15:33:55 | AI calendar, Daily Journal and Today Plan | Add seven-day learning journal |
| `abe7ba4` | 2026-09-27 15:33:29 | AI calendar, Daily Journal and Today Plan | Move AI requests behind PlanWise backend API |
| `472b0df` | 2026-09-27 15:33:00 | AI calendar, Daily Journal and Today Plan | Refactor backend into AI planner and daily suggestion service |
| `d1e2ed8` | 2025-12-08 02:53:06 | First full application prototype | Upload all files |
| `088ad84` | 2025-12-08 02:34:09 | First full application prototype | Add project files without secrets and node_modules |
| `cc5b9eb` | 2025-04-29 01:39:53 | Project foundation | Add files via upload |
| `ef75a68` | 2025-04-29 01:38:28 | Project foundation | Update README.md |
| `2ff3dc6` | 2025-04-29 01:38:01 | Project foundation | Create server.js |
| `e6b2e99` | 2025-04-29 01:30:43 | Project foundation | Add files via upload |
| `fd68f59` | 2025-04-29 01:19:56 | Project foundation | README.md |
| `fa019d5` | 2025-04-29 01:19:21 | Project foundation | Initial commit |

Full commit IDs and the branch audit snapshot are in [docs/changelog-commits.json](docs/changelog-commits.json).

## Maintaining this changelog

The public `/changelog` page reads [changelogData.json](client/src/components/Changelog/changelogData.json). Add or revise milestone summaries there and add the corresponding commits to the audit manifest. Keep counts and the audited-through SHA in sync, then run:

```bash
node scripts/generate-changelog.js
node scripts/generate-changelog.js --check
```

The page is static and does not query GitHub or require a GitHub credential at runtime. This changelog records the history before the documentation/page commit itself; include that commit in the next audit when the next update is made.
