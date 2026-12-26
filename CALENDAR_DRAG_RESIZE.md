# Calendar drag & resize

This branch builds on `feature/custom-ai-categories`. It preserves cloud accounts, custom categories, AI classification, billing and administrative functions.

## Installation (staging first)

1. Back up important data. In the same Supabase project already running migrations 001–003, open SQL Editor, paste the complete `supabase/004_event_time_edits.sql` and click Run. This adds two account-scoped functions; it does not rewrite the existing events or membership records. If 003 has not been installed yet, run it first.
2. In Render, select the frontend Static Site, switch its deploy branch to `feature/calendar-drag-resize`, and deploy. Existing environment variables, root `client`, build command and rewrite remain the same.
3. If the backend already runs `feature/custom-ai-categories`, this feature does not change Express; otherwise also deploy the matching branch to keep the AI category API compatible. No Stripe or auth reconfiguration is required.

## How to use

- In Week or Day view, drag the card body to move the event. In Week view you may also move to another day within the displayed week. Start time moves in 15-minute increments relative to the original start, maintaining elapsed duration.
- Drag the upper/lower grip to adjust the start/end. Minimum resized duration: 15 minutes. The day grid scrolls near its edges. Escape, lost pointer, or releasing outside the calendar cancels.
- A preview shows new time and duration. Red indicates overlap even with a filtered-out category. Releasing over a conflict shows the event names and times. Cancel leaves the original time intact; Move anyway saves the overlap without moving other events.
- A simple tap/click opens event details. Edit time is an accessible alternative and works in Month view (including arbitrary dates beyond the currently visible week).
- Supabase checks the current account's full cloud calendar before saving. It requires acknowledgment of overlaps and rejects an outdated edit if the same event's original time has changed on another device. Other event details and category IDs are retained. The frontend derives conflict markers from actual overlaps instead of retaining stale flags.

## Acceptance checks

Use two test accounts: move and resize a task, check refresh and another device; drag to an adjacent (non-overlapping) slot, then onto another task; cancel, then confirm; hide a conflicting category and repeat; check a separate account cannot see or edit another user's event; move across days; resize a cross-midnight event; edit time from Month view; simulate disconnect and check the error/actual stored time. If multiple devices edit the same event, confirm stale edits trigger a refresh rather than overwriting current data.

Automated checks: `cd client && CI=true npm test -- --watchAll=false --runInBand`; `npm run build` with frontend env configured. UI tests mock pointer geometry and cloud responses. The migration was exercised locally in embedded PostgreSQL with simulated auth/RLS and two accounts. Live Render, hosted Supabase, and actual device/browser gesture behavior still need staging acceptance.
