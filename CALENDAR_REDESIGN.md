# PlanWise calendar workspace redesign

This branch builds on feature/owner-admin-dashboard, and changes only the signed-in calendar UI and its header. It does not change authentication, database schema, AI provider, Stripe billing, membership rules, journal storage, or admin routes.

## New layout

- Desktop: mini month navigation, calendars/filters, upcoming events and journal learning progress at left; calendar in the center; collapsible AI assistant at right.
- The responsive design hides the date sidebar behind a Dates button on narrower screens. On phones the weekly/monthly grid can scroll horizontally and the Day view is available; AI assistant stacks below the calendar.
- Week runs Monday to Sunday. Week and day views display all 24 hours, with scroll-to-time, 24-hour labels, local-browser time and a current-time indicator. Month/day/week remain available.
- At 60 px/hour, a 10:30–12:30 event starts 630 px from midnight and is 120 px high. The renderer clips multi-day events to each date. Overlapping events in the same connected group get separate columns. Repeated local DST hours remain readable but use wall-clock coordinates, not a UTC axis.
- Appointment, task, and flagged-conflict colors use existing event kind/conflict fields. Filters change only display, not stored events. Statistics are based on all valid events in the selected period; planned time is the sum of durations, not the union of occupied time (overlaps count twice).
- New event form creates appointments or tasks using the existing account-scoped Supabase event insertion API. Time slots and month day add buttons also open the form. Click any event for details; deleting one item requires confirmation. Clear all remains behind the calendar actions menu and retains its existing confirmation. Manual events don't invoke the model or run the automatic scheduler. The editor intentionally doesn't add drag/drop or edit-in-place.
- The AI assistant retains existing natural-language planning/cancellation and quota handling. On successful scheduling the calendar navigates to the first new event's date. Suggested prompts fill the composer, not send automatically. Closing the assistant retains chat state for the current session.
- The Daily Journal, Today Plan, Upgrade, Admin, and logout entries remain available; premium access control is unchanged.

## Deployment

Test frontend branch `feature/calendar-workspace-redesign` using the same compatible current V2 backend, or merge into your deployed `feature/owner-admin-dashboard` branch after acceptance. Only frontend needs rebuilding. Do not change any existing Render environment variables, Stripe configuration or Supabase tables. Keep the existing /* -> /index.html rewrite.

## Verification

Local commands:

```bash
cd client
CI=true npm test -- --watchAll=false --runInBand
npm run build
cd ../server
npm test
```

Browser/staging checklist (use test accounts):

1. Sign in to a Basic account; verify calendar data loads and the Today Plan tab is still locked.
2. Add an appointment 10:30–12:30. Confirm its block starts halfway between 10 and 11 and ends between 12 and 13. Reload and check cloud persistence.
3. Add overlapping and cross-midnight events. Confirm separate columns and correct segments; click cards for details.
4. Navigate month/week/day, mini-calendar and Today. Test filters and current-time display.
5. Manually delete one test event using its confirmed dialog; verify the deletion persists after reload.
6. Open the AI assistant, submit a test prompt, verify the result appears in the calendar, and collapse/reopen the assistant.
7. Test desktop and narrow phone widths, including horizontal scrolling, Dates navigation, the event form, and chat. Confirm Admin Dashboard and membership page still open for authorized accounts.
8. Use a second account to verify calendar isolation.

Automated tests cover layout geometry, overlap groups, midnight splitting, navigation, statistics, filters and add/delete UI callbacks. These tests and a production build do not prove live cloud integration or all browser rendering details.
