# PlanWise Changelog

Product updates grouped by version, with the newest version first.

Version labels describe product milestones and ongoing releases, independently of GitHub tags and npm package versions.

## v2.10 — PlanWise iOS development preview

An isolated mobile development target shares the existing PlanWise account and cloud workspace; not released or deployed.

- **Added:** A bundled iOS development target reuses the calendar, journal, habits and Today Plan web components.
- **Security:** Memory-only native sessions and opt-in native API origin; no native checkout or production configuration change.
- **Improved:** Mobile safe-area layouts and foreground refresh; native device and staging cross-device validation remain pending.

## v2.9 — A calmer workspace & daily habits

A fresh visual direction, an interactive planning preview, and real habit streaks that fit into your calendar.

- **Added:** Try a hands-on, interactive planner on the redesigned homepage before signing in.
- **Added:** Choose daily hobbies or create custom habits, explicitly check in, and explore current and best streaks in a monthly calendar.
- **Added:** Today Plan suggests available time for unfinished hobbies without automatically adding events or counting them as completed.
- **Improved:** Click the PlanWise brand to return to the public homepage while keeping your session.
- **Improved:** Calendar, Journal, Today Plan, account, billing, legal, changelog and administration screens share a restrained paper-and-green visual system.
- **Improved:** Calendar conflict confirmation replaces the event-detail dialog instead of stacking dialogs.

## v2.8.2 — Version at a glance

Find the current PlanWise version and release history right from the workspace.

- **Added:** A clickable version number in the bottom-left of the calendar, Daily Journal and Today Plan workspace opens the Changelog without interrupting your work.
- **Improved:** The homepage and app read the current version directly from the release history, so the version number stays synchronized automatically.

## v2.8.1 — Consistent version updates

Every PlanWise update now has a version number and accompanying release notes.

- **Improved:** New releases follow a consistent versioning workflow with an automatically generated Changelog.
- **Improved:** Release history is checked against previous versions and recorded Git commits.

## v2.8 — Personalized planning & conversational journal

Start planning on day one and record your day simply by chatting.

- **Added:** First-use goal conversation captures priorities, deadlines and routine preferences, with an editable saved profile.
- **Improved:** Today Plan uses goals, journal history and calendar availability without a seven-day waiting period for Premium and Lifetime members.
- **Improved:** Journal messages are automatically saved and organized; manual notes remain available without AI.
- **Added:** Optional Oura Workout and Stress data and a separate recent-history panel. Imported Oura data stays separate from the AI model.
- **Added:** Public changelog with searchable, categorized version history.

## v2.7 — Oura integration & wellness journal

Bring your wearable data into Daily Journal.

- **Added:** Read-only Oura authorization, secure connection credentials, disconnection and daily sleep, readiness, activity and available overnight heart metrics.
- **Added:** Daily wellness overview with trend charts, date navigation and calendar snapshot.
- **Added:** Public privacy policy and terms, including integration permissions and AI data-handling disclosures.
- **Fixed:** Improved permission verification and first synchronization; missing supplemental sleep data no longer blocks daily scores.

## v2.6 — Drag, resize & conflict-aware editing

Edit events directly on the calendar.

- **Added:** Drag events to move them, resize their duration, and edit dates or times through accessible controls.
- **Added:** Live time previews and overlap review, including events in hidden categories.
- **Improved:** Cloud-side conflict checks, explicit overlap confirmation and protection against outdated changes from another device.

## v2.5 — Custom categories & AI organization

Organize plans around your own categories.

- **Added:** Create, rename, color, filter and delete personal categories; assign and reassign events.
- **Added:** AI recognizes existing categories or suggests reusable new categories, with a rule-based fallback.
- **Improved:** Category isolation and duplicate prevention; deleting a category preserves its events as Uncategorized.

## v2.4 — Redesigned calendar workspace

A clearer calendar with flexible navigation and a dedicated assistant.

- **Added:** Responsive calendar workspace with a mini calendar, upcoming events, filters and a collapsible AI assistant.
- **Improved:** Month, week and day views, precise time positioning, overlapping event columns and cross-midnight display.
- **Added:** Manual event creation, confirmed deletion, calendar statistics and suggested assistant prompts.

## v2.3 — Owner administration & usage visibility

Management insights through an owner-only dashboard.

- **Added:** Read-only owner dashboard for registration, activity, membership, payments and AI request usage.
- **Added:** Search, filtering and activity trends; account and billing access is restricted to the authorized owner.
- **Note:** Separate internal QA tooling tests 20 virtual account configurations in test mode. It is not a public feature or real customer/revenue data.

## v2.2 — Cloud accounts & secure billing

Move from a local prototype to account-scoped cloud storage.

- **Added:** Supabase authentication, registration, password recovery and per-account calendar and journal synchronization.
- **Added:** Server-verified Basic, Premium and Lifetime membership with Stripe Checkout and webhook handling.
- **Improved:** Account data isolation, AI limits, billing safeguards and reproducible dependency setup.
- **Fixed:** Anonymous homepage loading error; old demo accounts and entitlement flags are not automatically migrated.

## v2.1 — Smarter bilingual scheduling

More reliable natural-language planning in a flexible workspace.

- **Added:** Configurable AI provider with DeepSeek alongside the existing OpenAI workflow.
- **Improved:** Chinese multi-event parsing, English and Chinese title extraction and duration interpretation.
- **Improved:** Tasks with deadlines are scheduled backward from their cutoff; assistant summaries are chronological.
- **Improved:** Resizable split calendar and assistant workspace, provider documentation and diagnostic improvements.

## v2.0 — AI calendar & journal-based planning

A unified assistant replaces separate prototype features.

- **Added:** Natural-language calendar assistant for appointments, flexible tasks, deadlines, travel blocks and conflict detection.
- **Added:** Daily Journal and the first Today Plan experience, originally based on seven journal days.
- **Added:** Basic, Premium and Lifetime plan presentation and initial Stripe Checkout integration.
- **Improved:** Moved AI requests to the backend, refined navigation, local calendar dates and configuration; removed legacy standalone tools.

## v1.1 — First full application prototype

The initial scheduling concept becomes a working web application.

- **Added:** React frontend and Express backend for natural-language event entry and automated scheduling.
- **Added:** Early task scheduling, group availability, habit recommendations and account/payment interfaces.

## v1.0 — PlanWise foundation

The project begins.

- **Added:** Initial repository, project documentation and license.
- **Added:** Project dependencies and first server implementation.

## Technical history

The internal [commit audit](docs/changelog-commits.json) preserves 114 unique historical commits across 9 branches, including separately marked QA tooling. Timestamps and individual commit subjects are deliberately omitted from the product-facing changelog.

The website reads [changelogData.json](client/src/components/Changelog/changelogData.json). For future updates, use the release workflow in [AGENTS.md](AGENTS.md), then run:

```bash
node scripts/release-changelog.js release-notes.json
node scripts/generate-changelog.js --check
```

The newest release may await its actual commit SHA until the next update. The log is static and does not fetch GitHub at runtime.
