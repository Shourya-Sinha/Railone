# RailwayOne Pro 🚆 — demo railway booking prototype

> ## ⚠️ DEMO ONLY — NOT VALID FOR TRAVEL
> RailwayOne Pro is an **original, independent prototype** for demonstrating a railway booking user experience.
> It is **not** affiliated with, endorsed by or connected to Indian Railways, CRIS, IRCTC or RailOne. It uses none of their logos, assets or APIs.
> All stations, trains, PNRs, running status, fares and payments are **sample or simulated data**.
> Tickets show demo markings; QR payloads and PDF receipts identify them as **not valid for travel**. They must never be used as travel credentials.
> No real money moves: payments use a built-in sandbox simulator.

A full-stack demo with an installable PWA and a separate bare React Native client: React + TypeScript + Vite + Tailwind on the web; Node + Express + TypeScript + PostgreSQL + Prisma on the back end.

| Mobile home | Station search | Mock trains | Demo ticket | Admin overview |
|---|---|---|---|---|
| ![](docs/screenshots/m-home.png) | ![](docs/screenshots/m-station-picker.png) | ![](docs/screenshots/m-unreserved-trains.png) | ![](docs/screenshots/m-ticket.png) | ![](docs/screenshots/d-admin-overview.png) |

---

## Features

**Traveller app** (bottom navigation on phones, navy sidebar on tablet and desktop):
- **Home:** greeting, profile shortcut, and a journey card with Unreserved, Reserved and Platform tabs, From/To with swap, and date chips. Also quick actions, recent demo bookings, wallet and help.
- **Unreserved ticket wizard:** journey → choose Ordinary, Mail/Express or Superfast (no individual train selection) → passengers (live server-side fare quote) → review with a required demo acknowledgement → sandbox checkout (15-minute hold) → ticket.
- **Platform ticket:** ₹10 per person, valid for 2 hours.
- **Reserved search:** mock class availability and days of run.
- **PNR status** and **running status**, both simulated.
- **Station search:** dataset-backed autocomplete by name, city or code, with codes shown beside names. Popular stations, recent searches (localStorage) and graceful handling of unknown stations. The PWA and native client cache the sample station catalog for offline selection.
- **Ticket detail:** a compact ticket card with the persisted booking reference, route, passenger counts, ticket/train type, class and fare, plus the actual booking status and server-provided validity. It includes stable display-only demo codes and a five-minute countdown that expires without changing the booking; no QR code is shown. The ticket is print-friendly, has a **downloadable PDF receipt** and a **cancellation simulation** with a refund preview, and carries the disclaimer **“DEMO TICKET - NOT VALID FOR ACTUAL RAILWAY TRAVEL.”**
- **My tickets** (active/past), **booking history** (filters), and a **wallet** with demo top-ups and a transaction ledger.
- **Offline-first mutations:** web uses IndexedDB and mobile uses AsyncStorage + NetInfo for account-scoped pending/syncing/synced/rejected queue states. Booking requests remain drafts—not tickets—and cached fare estimates are not approved; the server validates and calculates the amount before payment. Cancellation stays pending until accepted. Payments, wallet/top-ups, OTP verification, mPIN reset and all sign-in remain online-only.
- **Phone/mPIN entry:** the unauthenticated web/native startup uses the RailOne six-digit mPIN screen for a remembered account, with a phone-entry path for a different user, OTP-based mPIN reset, and phone/OTP/mPIN registration. The development OTP is printed to the API server terminal only; there is no SMS provider, so phone signup and mPIN reset stay unavailable in production until delivery is configured.
- **Biometrics:** mobile can protect an explicitly saved mPIN in the platform keychain and still submits it to the server for verification. Browser biometric sign-in is visibly unavailable until a server-verified browser credential flow is configured; the UI never fakes a successful biometric check.
- **Profile and settings**, including PWA install. Also **notifications**, **help and support** (FAQ search plus a demo support form), and a legacy email/password sign-in route for seeded/admin accounts. The prototype notice appears at login and each demo ticket includes an explicit non-travel disclaimer.
- Skeleton loaders, empty and error states, inline validation, toasts, accessible forms (labels, `aria-*`, keyboard listbox, 44px+ touch targets, focus rings) and reduced-motion support.

**Admin console** (`/admin`, role `ADMIN` only):
- Overview KPIs with SVG charts.
- Users (search, filter, enable/disable), bookings, transactions.
- **Station dataset management** (add/edit).
- System health (database latency, memory, migrations).
- Error and audit logs.
- All lists have search, filters and pagination.

**Backend:**
- REST API with zod validation and a consistent error shape `{ error: { code, message, details?, requestId } }`.
- scrypt password hashing and httpOnly session cookies (only an HMAC of the token is stored); six-digit mPINs are HMAC-peppered with `SESSION_SECRET` before scrypt hashing.
- Development-only, in-memory phone OTP challenges (five-minute expiry, five attempts, single use) with masked phone + code logging to the API terminal. OTPs are not returned in development responses, and production requests fail closed until an SMS provider is configured.
- RBAC middleware, CSRF header check, Helmet CSP, and rate limiting (global, auth, OTP, mPIN and payments).
- **Server-side fare calculation** from a clearly versioned demo fare table.
- Payment simulator, audit logging, error logging (server and client), Prisma migrations and an idempotent seed.
- Durable idempotency receipts for offline-capable booking creation, profile patches and cancellation requests; receipt and domain response persist transactionally per account/key, with mismatched key reuse rejected.

**Native mobile client** (`mobile/`): a separate bare React Native app with Home, Journey, Tickets and More tabs; account, booking, wallet, notification, support and admin flows; and the same API/session model. It is a prototype client: schedules, fares, availability, tickets and payments remain simulated. See **[mobile/README.md](mobile/README.md)** for setup, API-server configuration and debug/release build instructions. The JavaScript app passes its typecheck and Jest tests; a native APK build/device run has not been verified here.

See **[docs/API.md](docs/API.md)** for the full API reference.

---

## Quick start (local development)

Requirements: **Node.js ≥ 20.19**, npm 10, and **PostgreSQL 14+**. Postgres can be local or run via Docker.

```bash
# 1. Install dependencies (npm workspaces: server + web)
npm install

# 2. Configure the environment
cp .env.example .env
#    then set SESSION_SECRET to a long random value:
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

# 3. Start PostgreSQL (pick one)
docker compose up -d db                      # Postgres 17 on localhost:5432 (matches .env.example)
# or create a local role/db: user railway / pw railway_dev_pw / db railwayone

# 4. Create the schema and load the demo data
npm run db:deploy      # apply migrations (use db:migrate while developing the schema)
npm run db:seed        # sample stations, demo + admin accounts, sample history (re-runnable)
```

### Run the backend and frontend (two terminals)

```bash
# Terminal 1 — API (Express + tsx watch) on http://localhost:4000
npm run dev:server

# Terminal 2 — Web app (Vite dev server) on http://localhost:5173  (proxies /api → :4000)
npm run dev:web
```

Open **http://localhost:5173** to see the RailOne mPIN entry screen. The seeded traveller can sign in using phone `9876543210` and mPIN `123456` (configured by `SEED_DEMO_PHONE` / `SEED_DEMO_MPIN`). After a successful sign-in, the browser remembers only the display name and phone; it never saves the mPIN. Use **Different User?** to enter another phone. New users register with a phone number, request a demo OTP, read that code in the API server terminal, then verify it and set an mPIN. The OTP is not texted.

The seeded admin remains available through **Email / administrator sign-in** at `/legacy-sign-in` using `admin@railwayone.dev` / `Admin@12345`. This older password path is retained for admin/legacy accounts; mPIN accounts use the phone flow above. Change all seeded values before any shared deployment.

### Production-style run (single port)

```bash
npm run build          # server → server/dist, web → web/dist (with service worker)
npm start              # Express serves the API and the built PWA on http://localhost:4000
```

### Docker Compose (whole stack)

```bash
export SESSION_SECRET=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")
docker compose up --build
# → http://localhost:4000   (migrations + idempotent seed run on container start)
```

> The Dockerfile and compose file use standard images (`node:20-bookworm-slim`, `postgres:17-alpine`), but they weren't run in the environment this project was built in. The same steps were verified natively instead.

---

## Sandbox payment cheat sheet

| Method | Succeeds | Declines |
|---|---|---|
| Demo UPI | `success@demoupi` (any `name@demoupi`) | IDs starting with `fail`, e.g. `fail@demoupi` |
| Demo card | `4111 1111 1111 1111`, `5555 5555 5555 4444` | `4000 0000 0000 0002` |
| Demo wallet | When the balance is enough | When the balance is too low |

For cards, any future `MM/YY` expiry and any 3-digit CVV work. Only the last 4 card digits are stored. Sample PNRs: `2451837690`, `4120985563`, `8347201196`. Sample trains for running status: `12345`, `13021`, `12801`, `15273`.

## Demo rules (enforced on the server)

- **Demo fare model `DEMO-FARE-2026.3`:** unreserved Second Class (`II`) estimates for BKG–PNC, RJPB, PNBE, DNR, FUT and BKP (either direction) are ₹10 Ordinary, ₹35 Mail/Express and ₹50 Superfast per adult. They use minimum-fare inputs from Railway Board Commercial Circular 24/2025 ([official circular](https://indianrailways.gov.in/railwayboard/uploads/directorate/traffic_comm/Comm_Cir_2025/CC_24_2025.pdf)), effective 26 Dec 2025: the Second Class Ordinary non-suburban minimum chargeable fare is ₹10; the Mail/Express Second Class base at its 50 km minimum is ₹31; and the listed Superfast supplementary charge is ₹15. The prototype rounds the Mail/Express inputs up to ₹5, yielding the estimates above. The route-mileage/minimum-band assumption has not been verified, so these are not live RailOne or train-specific quotes; no digital-booking discount is modeled. Child fares follow the prototype's half-base-fare calculation.
- **Distance display:** the server derives displayed `distanceKm` from sample-station coordinates using great-circle distance × 1.22 with a 5 km minimum. This is a geographic demo estimate, not rail mileage or chargeable railway distance; the BKG short-route override uses the listed station pair, not this value. No BKG rail mileages are presented as verified.
- **BKG local-service reference:** for the six listed BKG links, the Unreserved journey page shows the [official ECR Danapur Operating page](https://ecr.indianrailways.gov.in/view_section.jsp?fontColor=pink&backgroundColor=black&lang=0&id=0%2C6%2C335%2C418)'s MEMU pair references: 63339/63340 RGD–DNR–RGD and 63261/63262 FUT–BXR–FUT. The official listing establishes only those pair/corridor references; it does not verify intermediate stops, a BKG call, operating days or timings. This is reference information, not a timetable or selected service.
- **Other routes:** all other station pairs retain the illustrative slab model and prototype category amounts.
- **Evidence status:** the Ministry of Railways' 26 Dec 2025 fare revision is described in the [PIB release](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2208532&reg=3&lang=2). Exact BKG route mileposts, live RailOne quotes, current local-service stops/timings, and digital-booking discount eligibility have not been verified.
- **Unreserved tickets:** 1–4 passengers with at least one adult; journeys for today or tomorrow (IST) only; source ≠ destination.
- **Cancellation:** confirmed, still-valid unreserved tickets only. The refund is the total minus ₹15 clerkage per passenger, credited to the demo wallet. Platform tickets can't be cancelled.
- **Payment hold:** unpaid bookings expire after 15 minutes.
- **Wallet top-ups:** ₹100–₹10,000 each, up to a ₹20,000 balance.

---

## Tests

```bash
npm test                  # server (Vitest: unit + API integration) then web (Vitest + Testing Library)
npm run test:e2e          # Playwright e2e against http://localhost:4000 (build + seed first)
npm run typecheck         # strict TypeScript for server + web
(cd mobile && npm test && npm run typecheck)  # native-client unit tests + TypeScript
```

| Suite | What it covers |
|---|---|
| `server/tests/unit/fare.test.ts` | Fare slabs, surcharges, child fares, rounding, platform fares, refunds |
| `server/tests/unit/stations.test.ts` | Station search ranking, code/name/city matching, unknown input |
| `server/tests/unit/journey.test.ts` | Journey validation: same station, date window, passenger limits |
| `server/tests/unit/payment.test.ts` | Simulated payments: Luhn, expiry, CVV, UPI rules, declines, wallet balance |
| `server/tests/integration/api.test.ts` | Auth, RBAC, CSRF header, booking → pay → cancel, validation errors, admin endpoints |
| `web/src/components/__tests__/StationPicker.test.tsx` | Station selection UI: popular, autocomplete, keyboard, recents, excluded station, errors |
| `web/src/lib/__tests__/*.test.ts` | Client validation, recent searches, IST dates, payment input, open-redirect guard |
| `web/e2e/*.spec.ts` | Login-only warning visibility; full unreserved booking with failed then successful payment, ticket preview countdown and cancellation; platform ticket; RBAC; admin; session lifecycle |
| `mobile/__tests__/App.test.tsx` | Root native app shell render smoke test |
| `mobile/src/__tests__/config.test.ts` | Native-client API URL normalization, local HTTP policy, HTTPS enforcement and credential rejection |
| `mobile/src/__tests__/offlineQueue.test.ts` | UUID idempotency-key shape, account-scoped durable queue persistence and malformed-record rejection (Jest: 3 suites, 7 tests total) |

The integration tests use an **isolated Postgres schema** (`rw1_test`, or `DATABASE_URL_TEST`), which is migrated and seeded automatically. They never touch your dev data.

For Playwright, install a browser once with `npx playwright install chromium`, or point `PLAYWRIGHT_BROWSERS_PATH` at an existing install. Set `E2E_BASE_URL` to test another host.

---

## Project layout

```
railwayone-pro/
├─ server/                     Express + Prisma API
│  ├─ prisma/                  schema.prisma, migrations/, seed.ts
│  ├─ data/stations.sample.json   ← replaceable station dataset (+ stations.schema.json)
│  ├─ src/config/env.ts        validated env vars (refuses to start without secrets)
│  ├─ src/domain/              pure logic: fare, fareTable, stationSearch, journey, trains, payment, qr, pnr, runningStatus
│  ├─ src/middleware/          auth/RBAC, CSRF header, rate limits, validation, errors, request IDs
│  ├─ src/services/            bookings/payments, sessions, audit, receipts (PDF), station cache
│  ├─ src/routes/              auth, stations, journey, bookings, account, admin, system
│  └─ tests/                   unit + integration
├─ web/                        React PWA
│  ├─ src/components/ui/       design-system primitives (Button, Card, Field, Sheet, Badge, …)
│  ├─ src/components/          AppShell, StationPicker, TicketCard, QRCode, PaymentMethods, …
│  ├─ src/pages/               traveller screens          src/admin/  admin console
│  ├─ src/lib/                 api client, formatting, IST dates, validation, recents
│  └─ e2e/                     Playwright specs
├─ mobile/                     bare React Native app (see mobile/README.md)
├─ docs/API.md · docs/screenshots/
├─ Dockerfile · docker-compose.yml · docker/entrypoint.sh
└─ .env.example
```

### Replacing the station dataset
Edit or replace `server/data/stations.sample.json`. It must conform to `stations.schema.json`: `code, name, city, state, zone, lat, lng, isPopular`. Then re-run `npm run db:seed`, which upserts stations by code. Admins can also add or edit stations at `/admin/stations`.

## Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `SESSION_SECRET` | ≥32 characters, used to HMAC session tokens. **Required**; the example value is rejected in production. |
| `SESSION_TTL_HOURS` | Session lifetime (default 72) |
| `CORS_ORIGINS` | Comma-separated allowed browser origins |
| `COOKIE_SECURE` | `true` behind HTTPS |
| `TRUST_PROXY` | Number of proxy hops to trust for client IPs |
| `FRAME_ANCESTORS` | CSP `frame-ancestors` (default `'self'`) |
| `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX`, `PAYMENT_RATE_LIMIT_MAX` | Rate-limit budgets |
| `WEB_DIST_DIR` | Built web app served by Express (default `../web/dist`) |
| `SEED_DEMO_*`, `SEED_ADMIN_*` | Credentials for the seeded demo accounts; `SEED_DEMO_PHONE` / `SEED_DEMO_MPIN` enable the traveller mPIN demo login |
| `DATABASE_URL_TEST` | Optional separate database for integration tests |

## Security notes
- No secrets are hard-coded: config is validated at boot, and `.env` is git-ignored.
- Passwords and mPINs use scrypt with a per-value salt; mPIN input is HMAC-peppered with `SESSION_SECRET` first. Disabled users cannot start new sessions.
- Mobile biometric opt-in uses `react-native-keychain` with current-set biometric access control and device-only accessibility. The unlocked mPIN is sent to the server for normal verification; it is never stored in AsyncStorage. A biometric reset or unavailable authenticator is reported rather than treated as success.
- Cookies are `httpOnly` and `SameSite=Lax`, with `Secure` configurable. Mutations also require the `X-RW1-Client` header.
- Helmet sets a strict CSP (no third-party origins). Request bodies are limited to 32 KB.
- Payment card data is never stored beyond the last 4 digits, and no real payment provider is contacted.
- Audit log entries record logins, registrations, bookings, payments, refunds, top-ups and admin changes.

## Licence
MIT for the code in this repository. Station names and codes are public geographic references, used here as sample data only.
