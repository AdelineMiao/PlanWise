# PlanWise iOS development preview

This isolated branch adds a bundled Capacitor iOS target around the existing React app (not a remote website wrapper). Calendar, AI scheduling, journal, habits, and Today Plan reuse the exact current web components and Supabase per-account data/storage contracts. No schema migration or separate account database. App foreground emits the existing focus refresh; active screen polling remains in place.

## Build (macOS, Xcode required for native compile/device)

From `client/`, install locked dependencies with `npm ci`. Obtain **staging** public configuration. Never put service-role keys, Stripe secrets, AI keys, or credentials into React environment variables.

```bash
export REACT_APP_SUPABASE_URL='https://YOUR-STAGING-PROJECT.supabase.co'
export REACT_APP_SUPABASE_PUBLISHABLE_KEY='YOUR-STAGING-PUBLIC-KEY'
export REACT_APP_API_BASE_URL='https://YOUR-STAGING-API.example/api'
export REACT_APP_WEB_BASE_URL='https://YOUR-STAGING-WEB.example'
npm run ios:sync
npm run ios:open
```

If no native project exists, run `npm run ios:add` once after `npm run build:ios`. The native target uses Swift Package Manager. The initial Capacitor 7 CLI add command can create the SPM project but report a CocoaPods/Podfile error; if the Xcode project and CapApp-SPM directory exist, run the normal ios:sync command, which detects SPM correctly. Configure Signing & Capabilities using your Apple team, unique bundle identifier and iOS deployment target; then select a simulator/device and Run. The bundle ID is provisional `day.planwise.app`.

Enable `PLANWISE_ALLOW_IOS=true` only on the **staging** API server alongside its existing CLIENT_URL. This adds only `capacitor://localhost` to the allowlist; account authorization still requires existing bearer token validation and Supabase RLS. Production config and code are untouched.

## Authentication / security
Email/password sign-in uses the same Supabase project as web. Native session is memory-only for this preview, with no web localStorage token persistence. A cold app restart requires sign-in again, until an audited Keychain adapter is implemented. Sign-out removes active session. Password-reset and signup email verification open the configured HTTPS web flow, then users sign in again on iOS. No custom deep link/Universal Links required for this initial design. Staging Supabase redirect allowlist must include the HTTPS callback routes. Never place confidential data in logs.

## Scope and limitations
- Existing membership is read and enforced by backend; iOS hides web upgrade and payment routes. No Stripe checkout, external purchase CTA, StoreKit, or purchase implementation in native preview.
- Existing linked Oura account data syncs using same authenticated endpoints. New Oura authorization currently performed on web; native direct OAuth/deep link and disconnect/reauthorization tests are future work.
- Existing shared data writes need a real staging two-device test. Never use production records to validate.
- Add native Keychain persistence, app icon, launch design, accessibility/device QA, account deletion/privacy declarations, App Store payment compliance, signing and review before distribution.
- Linux can build/test React bundle and inspect Xcode project source, not run native xcodebuild/device/simulator. No real accounts, health records or payment data were used for this isolated build.
