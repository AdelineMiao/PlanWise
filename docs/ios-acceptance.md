# PlanWise iOS — product acceptance and sync verification

## Objective

Deliver an installable iOS app that preserves the current Web product's core functionality and uses the same authenticated PlanWise account and cloud records. iOS is a client of the same service, not a second database or a separate account system. This is an isolated development deliverable, not an App Store release.

### Product requirements

- Adapt navigation and all core workflows to iPhone safe areas, touch input, keyboard, and narrow screens. Keep consistent PlanWise design and familiar screen labels.
- Existing email/password users sign in without re-registering. Supabase authentication identifies the same account on Web and iOS; protect the session and do not embed server or service-role keys.
- Read and write the existing per-user calendar, categories, journal, habits/check-ins, planning profile and entitlement data. The app must not invent a second local database or claim local-only demo actions synced.
- Existing backend continues to own AI parsing, Today Plan eligibility/quota and membership authorization. The mobile client cannot grant membership.
- Preserve Web compatibility. Develop against approved test infrastructure and synthetic accounts; no production changes or real payments.
- Support foreground refresh and network failure recovery. If concurrent updates collide, report the actual storage conflict policy; never silently claim unconfirmed changes.

## Cross-device acceptance (staging, two fresh synthetic accounts)

| Test | Steps | Pass condition |
| --- | --- | --- |
| Authentication | Sign in on Web then iOS with account A; sign out and relaunch iOS. | Same account ID; correct session and dashboard. Sign-out removes access. No server keys in client. |
| Calendar | Add a fixed event and flexible task on Web; open iOS. Add task on iOS, modify time and delete on Web. | Both clients reflect correct IDs, date/time/category and deletion after refresh. Conflict handling matches Web. |
| AI scheduling | In iOS, enter English, Chinese and mixed-language tasks, deadline and dependency examples. | Same authenticated server parser/scheduler as Web; user reviews proposed items; overlapping fixed events flagged. |
| Categories | Create/rename/change/delete category in either client. | Other client reflects same metadata and assigned events; no duplicate category. |
| Daily journal | Save an entry on Web, read/update it on iOS, return to Web. | Same date and content visible; last-write policy documented and no cross-account leaks. |
| Today Plan | Sign into Premium/Lifetime and Basic synthetic accounts; propose and approve suggestions. | Membership, generated tasks and planning profile reflect server eligibility; Basic cannot bypass authorization. |
| Habits | Add habit on iOS; check in on Web; archive/review streak. | Same habit/check-in history and streak visible on both; scheduling does not mark complete. |
| Reconnection | Background/foreground iOS, disconnect/reconnect network and retry an operation. | Refresh obtains latest confirmed state; no fake success, cross-account cache leak or duplicate creation. |
| Isolation | Account B opens all areas and attempts access to A's records using a staging test. | No A data and unauthorized writes are denied by RLS/backend; no credentials logged. |
| UI | Test iPhone compact/large sizes, keyboard, portrait, safe areas and user-specific screens. | No horizontal clipping/unreachable controls; calendar and all core editing paths usable by touch. |
| Auth lifecycle | Confirm registration/reset on test environment, including email callback/relaunch and cancellation. | Exact account and valid callback accepted; unexpected URL ignored; no secrets in logs. |

## Release gates

1. Build and run the Xcode target in an iOS simulator and on a physical iPhone; Linux web tests alone cannot establish device compatibility.
2. Run the cross-device matrix with a non-production Supabase/API environment and synthetic accounts. Record evidence for all rows, actual outcomes and unresolved defects.
3. Validate account creation/deletion, privacy disclosures, token handling, deep links, app icon, foreground behavior, and Apple review requirements. Existing Web entitlements may be read, but native billing and required in-app purchase compliance are separate work; do not expose a Web Stripe checkout as a native purchase workaround or collect real payments.
4. No production backend CORS change, secrets/configuration edits, deployment, branch merge, TestFlight/App Store submission or paid Apple Developer enrollment until the owner separately authorizes the exact action.
5. Only after release approval and confirmed launch should Portfolio and career records be updated as an actual iOS launch.

For Apple review requirements see https://developer.apple.com/app-store/review/guidelines/ and https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/. This checklist is a target, not evidence of tests passed.
