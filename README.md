# PlanWise

PlanWise is an AI calendar assistant that combines natural-language time management with a daily journal.

See [CHANGELOG.md](CHANGELOG.md) for the complete source-based update history, or open `/changelog` in the web app.

The product has two learning loops:

1. **Time Manager** — users can describe appointments, tasks, deadlines, and travel time in natural language. PlanWise extracts the request, detects fixed-time conflicts, and schedules flexible work into open calendar slots.
2. **Daily Journal → Today Plan** — users journal what they completed, what slipped, their energy, and tomorrow's focus. After a short goal conversation, Premium and Lifetime users can generate optional suggestions based on their priorities, recent independent journal history and calendar.

## Release workflow

Every completed update must bump the public version and update the Changelog
in the same commit (see [AGENTS.md](AGENTS.md)). Prepare a temporary JSON notes
file outside the repository:

```json
{
  "type": "patch",
  "title": "A clearer calendar",
  "summary": "Make everyday scheduling easier.",
  "categories": ["Calendar"],
  "changes": [["Fixed", "Corrected calendar event positioning."]]
}
```

Choose `patch` for fixes and maintenance, `minor` for features, or `major`
for major redesigns/breaking changes. The script calculates the next version
and updates the website data, Markdown and technical commit audit:

```bash
node scripts/release-changelog.js /path/to/release-notes.json
node scripts/generate-changelog.js --check
node --test scripts/release-changelog.test.js
```

The script reads local Git history from the previous audit head through HEAD.
When editing via the GitHub connector instead of a local clone, retrieve the
actual commits on the audited branch since the recorded audit head and provide
a JSON file containing `base` (previous audited SHA), `head` (verified current
branch SHA) and `commits` (newest-first array of objects with full `sha`,
ISO `date` and `subject`). Then use
`node scripts/release-changelog.js /path/to/notes.json --audit /path/to/audit.json`.
Never supply fabricated SHAs. Commit the completed update before starting the
next release. The latest release's own SHA is recorded during the following
release rather than creating a self-referential commit.

## Core product

### Calendar
- Natural-language event and task entry
- Chinese, English, and mixed-language input
- Fixed appointments
- Flexible tasks
- Deadlines
- Travel blocks
- Existing-calendar conflict detection
- Open-slot scheduling
- Event cancellation

### Daily Journal
- Mood
- Energy
- Completed work
- Unfinished work
- Reflection
- Tomorrow's focus
- Conversational check-in with automatic journal saving

### Today Plan
After a short, skippable goal conversation, Premium and Lifetime users can generate optional daily tasks based on their saved preferences, recent independent journal history and today's calendar. No journal-day minimum. Users select the proposed tasks before adding them. Apply migration 006 before deploying.

### Daily habits and streaks
- Add a preset or custom daily hobby and set its duration.
- Check in explicitly from the habit list or monthly streak calendar.
- See accurate current/best streaks, including history and archived hobbies.
- Today Plan proposes conflict-free hobby time alongside its AI-generated plan; users approve adding tasks to the calendar. Habit data is processed locally for these suggestions, not sent to the AI provider.
- Apply `supabase/007_habit_streaks.sql` before deploying. Habits are saved per account; the existing workspace remains usable if the migration is missing.

### Membership and Stripe
- Basic: Calendar + Daily Journal
- Premium: Today Plan
- Lifetime: Today Plan with one-time payment
- Stripe Checkout is created and verified on the backend.

## Cloud accounts and secure billing

This branch uses Supabase Auth, per-user Postgres storage, and authenticated Stripe Checkout plus webhooks. See [the cloud deployment guide](DEPLOY_CLOUD.md) for setup and the database migration. Supabase credentials are required to run this version.

## Architecture

```
React client
   |
   | REST
   v
Express server
   |
   +-- OpenAI Responses API
   |
   +-- Deterministic scheduling / conflict checks
   |
   +-- Stripe Checkout
```

OpenAI and Stripe secret keys live only on the server.

## Run locally

Requirements:
- Node.js 18+
- npm

### 1. Server

```bash
cd server
cp .env.example .env
npm install
npm start
```

Configure `server/.env`:

```
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-5.6-luna
STRIPE_SECRET_KEY=...
STRIPE_PRICE_ID_MONTHLY=...
STRIPE_PRICE_ID_LIFETIME=...
CLIENT_URL=http://localhost:3000
```

The app still supports a simple local parser and fallback Today Plan when `OPENAI_API_KEY` is not configured.

### 2. Client

```bash
cd client
cp .env.example .env
npm install
npm start
```

The client expects:

```
REACT_APP_API_BASE_URL=http://localhost:4000/api
```

Because Tailwind was previously used in the source without being declared directly, run `npm install` once after pulling this branch so the lockfile is refreshed.

## Main source files

```
client/src/components/Features/SmartEventEntry.js
client/src/components/Features/DailyJournal.js
client/src/components/Features/TodayPlan.js
client/src/Services/openAIservice.js

server/server.js
```

## Data storage

Cloud accounts use Supabase Auth and row-level security; calendars and journals are isolated by authenticated user ID. Billing entitlement writes are server-only. Old demo accounts and local data are not automatically migrated.

## Security

Do not commit real `.env` files. Rotate any OpenAI or Stripe keys that were previously committed to Git history.
