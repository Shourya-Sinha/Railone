# RailwayOne Pro mobile prototype

A bare React Native 0.89.1 Android app alongside the existing web app and Express API. This is not an Expo project or a WebView wrapper. The native screens use the shared API; all schedules, availability, fares, bookings, ticket output, wallet credits, PNR responses, running status and payments remain simulated and are not valid for travel.

## Requirements

- Node.js `22.13+` (22.x), `24.3+` (24.x), or `26+` (React Native 0.89.1 supported versions)
- Android Studio / Android SDK, an Android emulator or device, and a compatible JDK (JDK 17+ is recommended by the Android toolchain)
- Existing RailwayOne API and database running, or an HTTPS API environment configured for testing

The iOS project scaffold is also included; building it requires macOS and Xcode and has not been verified in this environment.

## Install and run

From this directory:

```sh
npm ci
npm run typecheck
npm test
npm start
```

In another terminal, install and run on an emulator/device:

```sh
npm run android
```

Build a debug APK:

```sh
npm run android:apk:debug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`.

## API server configuration

On the Android emulator, the default is `http://10.0.2.2:4000/api` (the emulator's host-machine alias). On the sign-in screen, use **Configure API server** to change the API base URL. The setting is persisted locally; it is not a credential. Enter an HTTPS URL for non-local hosts. A physical device can use a reachable HTTPS host, or a private LAN address for debug builds.

The native client sends the existing `X-RW1-Client` header and uses the API's HttpOnly `rw1_session` cookie. React Native networking stores the cookie in the platform cookie jar; the app uses the native cookie manager to flush/clear that session and never copies the session token or password into AsyncStorage.

## Offline behavior and local data

AsyncStorage holds the API base URL, a cached server `User` DTO (no credentials or session token), an account-scoped last-known wallet balance, public sample stations, route fare estimates, account-tagged mutation records, and account-scoped booking snapshots. Cached identity is not authentication: queue sync waits for successful server reauthentication. Supported profile/preferences changes, booking requests and cancellation requests persist with a UUID idempotency key and visible `Pending`, `Syncing`, `Synced` or `Rejected` status. Up to 1,000 booking drafts can be queued locally without syncing between submissions. While drafts are pending, their saved fare estimates reserve the cached wallet balance; an empty or insufficient available balance blocks another offline booking. A draft without a saved fare reserves the full balance. Reservations are local estimates only: nothing is charged offline, and server acceptance creates at most a pending-payment booking. The server recalculates and validates the fare before payment. Online payment and server wallet top-ups remain online-only; the mobile app also offers device-only offline demo credits for local affordability testing. Those credits are never uploaded, do not change the server wallet and cannot pay for an online booking. Password changes remain online-only. Once the server accepts or rejects a draft, its local estimate reservation is released. On sign-out, queued items stay attached to their account and are not sent under another account's session.

The API base URL can also be set before a build in `src/config.ts`. Debug builds permit cleartext HTTP for local development; release builds reject cleartext traffic.

## Release signing

`npm run android:apk:release` does not reuse the generated Android debug key. Configure an owner-controlled keystore outside the repository with these environment variables before building:

```text
RAILWAYONE_RELEASE_STORE_FILE=/absolute/path/to/release-key.jks
RAILWAYONE_RELEASE_STORE_PASSWORD=...
RAILWAYONE_RELEASE_KEY_ALIAS=...
RAILWAYONE_RELEASE_KEY_PASSWORD=...
```

Never commit the keystore or passwords. Release packaging is intentionally blocked unless all four values are provided; no debug-key fallback is permitted. A production release also requires approval, an HTTPS API, verified backend configuration, privacy/security review and any required official permissions or licenses. No real API or license has been purchased or configured here.

## Dependency audit note

The current production dependency audit reports five moderate advisories and no high or critical findings, in the shared `react-native-svg` / CSS selector-parser dependency chain. There is no advertised non-breaking remediation for the SVG dependency; the suggested QR-package downgrade is breaking and would not remove the shared SVG dependency. No forced downgrade or override was applied. Reassess the audit before any production release.

## Screens and flows

- RailOne-branded six-digit mPIN entry on unauthenticated app launch, with a returning-user greeting, different-user phone entry, mPIN reset and a read-only guest preview
- Phone registration via a development OTP printed to the API server terminal, followed by server-side OTP verification and six-digit mPIN setup. No SMS provider is configured, so production registration/reset fails closed.
- Optional native biometric mPIN unlock backed by `react-native-keychain` (current biometric set, device-only storage). Biometrics only unlock the mPIN locally; every sign-in is still verified by the server. No biometric success is simulated.
- Profile editing, legacy email/password sign-in, preferences and sign out
- Home shortcuts, unreserved journey fare/booking/review, simulated checkout and test ticket details/cancellation
- Platform pass estimate, acknowledgement, simulated checkout and ticket details
- Reserved train search (search-only), PNR sample lookup and fictional running status
- Ticket list/history, test wallet/top-up/transaction history, notifications and prototype support requests/FAQs
- Administrator overview, user access management, bookings, transactions, station dataset management, health and error/audit logs

The blue train mark is reused from `web/public/pwa-512.png` in `assets/train-icon.png` and the Android launcher mipmaps.
