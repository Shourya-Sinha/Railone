# RailwayOne Pro — REST API (demo)

> **DEMO ONLY.** Every station, train, PNR, running-status, fare and ticket served by this API is sample or simulated data.
> The API doesn't connect to Indian Railways, CRIS, IRCTC, RailOne or any payment gateway, and it can't issue real tickets.

- Base URL: `http://localhost:4000/api` (in dev, the Vite server on `:5173` proxies `/api` to it)
- Format: JSON request and response bodies. Money is always **integer paise** (`totalPaise: 1500` = ₹15.00).
- Dates are `YYYY-MM-DD` and are evaluated in **IST (Asia/Kolkata)**.
- Every response carries `X-Request-Id` and `X-Demo-Notice` headers.

## Conventions

### Authentication
Sessions use an **httpOnly cookie** named `rw1_session`. You get it from `POST /auth/login`, `/auth/login-mpin`, `/auth/register`, or `/auth/register-phone`.
The server stores only an HMAC of the session token. Sessions expire after `SESSION_TTL_HOURS`. Phone/mPIN sign-in still requires a live server session; local remembered profile data never authorizes requests.

### CSRF protection
Every non-GET request must send the header **`X-RW1-Client: web`** (any non-empty value works).
A cross-site form can't set custom headers, and CORS limits which origins may read responses.

### Idempotency for offline-capable changes
`POST /bookings/unreserved`, `POST /bookings/platform`, `PATCH /me`, and `POST /bookings/:id/cancel` accept an optional UUID `Idempotency-Key`. Clients persist and reuse the same key for every retry of one queued mutation. The server stores the successful response with the domain change in one transaction, scoped to the authenticated user; the same key and request replay that response, while reuse with a different operation/body returns `409 CONFLICT`. Payment and wallet endpoints are intentionally not queueable and remain online-only.

The mobile client also caches the last server-confirmed wallet balance and fare estimates for routes/stations previously quoted. It can hold up to 1,000 account-scoped booking drafts locally without a sync between submissions and subtracts pending draft estimates from the locally available wallet amount. These are local affordability reservations only; no fare is charged or ticket confirmed offline, and every booking fare is recalculated by the server before online payment. A server-accepted booking remains `PENDING_PAYMENT` until paid; accepting/rejecting a queued request releases that draft's local reservation. Queue sync still requires server reauthentication.

The mobile app's offline Add Money option records simulated credits in a separate, account-scoped device ledger. It does not call `POST /wallet/topup`, create a server transaction, or synchronize later. These local-only credits may be included in offline booking affordability estimates but cannot pay a server booking. Actual server wallet top-ups and all payment endpoints remain online-only.

### Errors
All errors share one shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Enter a valid email address",
             "details": { "fields": [{ "field": "email", "message": "Enter a valid email address" }] },
             "requestId": "1b86cd23-…" } }
```

| Status | Codes |
|---|---|
| 400 | `VALIDATION_ERROR` (with `details.fields`), `BAD_REQUEST` |
| 401 | `UNAUTHENTICATED` |
| 402 | `PAYMENT_FAILED`, `INSUFFICIENT_BALANCE` (simulated declines; `details.txnRef` is included) |
| 403 | `FORBIDDEN` (wrong role, or missing `X-RW1-Client`) |
| 404 | `NOT_FOUND` |
| 409 | `CONFLICT`, `BOOKING_NOT_PAYABLE`, `BOOKING_NOT_CANCELLABLE` |
| 422 | `INVALID_JOURNEY` (e.g. same source and destination, or a date outside the allowed window) |
| 429 | `RATE_LIMITED` |
| 500 | `INTERNAL_ERROR` (logged to `ErrorLog`; the message is generic) |

### Pagination
List endpoints accept `page` (default 1) and `pageSize` (default 20, max 100). They return:
`meta: { page, pageSize, total, totalPages }`.

### Rate limits (per IP, configurable)
| Scope | Default |
|---|---|
| All `/api` | `RATE_LIMIT_MAX` = 600 per 15 min |
| `/auth/login`, `/auth/register`, `/auth/register-phone`, `/auth/otp/request`, `/auth/mpin/reset`, `/client-errors` | `AUTH_RATE_LIMIT_MAX` = 30 per 15 min |
| `/auth/otp/request` | 5 per 15 min, per IP |
| `/auth/login-mpin`, `/auth/mpin/reset` | 30 mPIN requests per 15 min, per IP; mPIN login also locks out a phone after five failures for 15 min |
| `/bookings/:id/pay`, `/wallet/topup` | `PAYMENT_RATE_LIMIT_MAX` = 60 per 10 min |

Responses carry IETF `RateLimit` / `RateLimit-Policy` headers.

---

## System
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/health` | – | `{ status: "ok", service, demo: true, time }` |
| POST | `/client-errors` | – | Body `{ message, stack?, path? }`. Stores a front-end error, which admins can view. |

## Auth
| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/auth/otp/request` | `{ phone, purpose: "REGISTER"|"RESET_MPIN" }` | `202 { message }`. In development the OTP is written to the API terminal; SMS delivery is not configured. Production returns `503` until a provider exists. Test mode additionally returns `testOtp` for automated integration tests only. |
| POST | `/auth/register-phone` | `{ name, phone, otp, mpin, email? }`. Phone and OTP are required; mPIN is exactly six digits. | `201 { user }` and sets the cookie. Development/demo flow only while SMS is unconfigured. |
| POST | `/auth/login-mpin` | `{ phone, mpin }` | `{ user }` and sets the cookie. Wrong credentials return `401`; repeated attempts are rate-limited/temporarily locked. |
| POST | `/auth/mpin/reset` | `{ phone, otp, mpin }` | `{ ok: true }`. Requires a single-use reset OTP; disabled in production until SMS delivery is configured. |
| POST | `/auth/register` | `{ name, email, phone?, password }`. Legacy email/password registration; password needs 8+ characters with a letter and a number. | `201 { user }` and sets the cookie |
| POST | `/auth/login` | `{ email, password }` | Legacy email/password login for existing/admin accounts. Wrong credentials return `401`. |
| POST | `/auth/logout` | – | `{ ok: true }` and clears the cookie |
| GET | `/auth/me` | – | `{ user, unreadNotifications }` |

`user` = `{ id, email: string|null, name, phone, mpinEnabled, passwordEnabled, role: "USER"|"ADMIN", walletBalancePaise, preferences, createdAt }`

## Stations (public)
The dataset comes from `server/data/stations.sample.json` and is seeded into the `Station` table.

| Method | Path | Description |
|---|---|---|
| GET | `/stations?q=pat&limit=10` | Autocomplete by code (exact code, then prefix), name or city (up to 50 matches). `limit` defaults to 10; catalog requests without `q` may return up to 500 sample stations so clients can cache the full dataset for offline search. Returns `{ results: Station[] }`. |
| GET | `/stations/popular` | `{ results }` |
| GET | `/stations/:code` | `{ station }`, or `404` for unknown codes |

`Station` = `{ code, name, city, state, zone, isPopular }`

## Fares
| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/fares/table` | – | `{ fareTable }`: the prototype's **DEMO-FARE-2026.3** slab table, selected BKG short-route inputs, rules and disclaimer |
| POST | `/fares/quote` | ✓ | Unreserved: `{ type:"UNRESERVED", from, to, journeyDate, trainType, adults, children }`. Platform: `{ type:"PLATFORM", station, persons }`. Returns `{ quote }`. |

`quote` = `{ fareTableVersion, disclaimer, fareNote?, distanceKm?, trainType?, classCode, baseAdultRupees?, surchargeRupees?, perAdultPaise, perChildPaise, adults, children, lines[{label,quantity,unitPaise,amountPaise}], totalPaise }`

**Important:** `DEMO-FARE-2026.3` remains a demo estimate, not an official or live RailOne quote. For unreserved Second Class (`II`) on BKG–PNC, RJPB, PNBE, DNR, FUT and BKP (either direction), it uses per-adult short-route estimates of ₹10 Ordinary, ₹35 Mail/Express and ₹50 Superfast. These use minimum-fare inputs from Railway Board Commercial Circular 24/2025, effective 26 Dec 2025 ([official circular](https://indianrailways.gov.in/railwayboard/uploads/directorate/traffic_comm/Comm_Cir_2025/CC_24_2025.pdf); [PIB release](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2208532&reg=3&lang=2)): ₹10 Ordinary minimum chargeable fare, ₹31 Mail/Express Second Class base at the 50 km minimum, and a ₹15 Superfast supplementary charge. Prototype ₹5 upward rounding yields the displayed estimates. The minimum-band assumption and exact BKG rail mileages have not been verified, and no live RailOne quote or digital-booking discount has been verified or modeled. `fareNote` on those quotes repeats the estimate limitation.

For those six BKG links, the web client also displays a read-only reference panel. It identifies the `distanceKm` value as a geographic demo estimate—not rail mileage or chargeable distance—and links to the [official Indian Railways fare enquiry](https://www.indianrail.gov.in/enquiry/FARE/FareEnquiry.html?locale=en). The [official ECR Danapur operating page](https://ecr.indianrailways.gov.in/view_section.jsp?fontColor=pink&backgroundColor=black&lang=0&id=0%2C6%2C335%2C418) reference lists MEMU pairs 63339/63340 RGD–DNR–RGD and 63261/63262 FUT–BXR–FUT; this listing does not verify intermediate stops, BKG calls, service days or timings. It is not returned as live API timetable data and does not affect fare, booking or payment behavior.

Current prototype behavior (not official rules):
- For the six BKG links above, adult fare inputs are ₹10 Ordinary, ₹31 Mail/Express basic fare (rounded up to ₹35), or ₹31 Mail/Express basic fare plus ₹15 Superfast surcharge (rounded up to ₹50). This bypasses the legacy ≤25 km Mail/Express waiver for those specified links only.
- Other station pairs retain the illustrative distance-slab model: adult fare = max(₹10, ceil5(slab base + applied category amount)); category amounts are ₹0 Ordinary, ₹15 Mail/Express (waived at estimates ≤25 km), and ₹30 Superfast.
- Child fare follows the prototype rule: max(₹5, ceil5(base × 0.5) + applied category amount). It is not a verified RailOne fare rule.
- 1–4 passengers per ticket, with at least one adult. Unreserved journeys are for today or tomorrow (IST).
- Platform tickets cost ₹10 per person (max 4), are valid for 2 hours, and can't be cancelled.
- `distanceKm` is a coordinate-derived demo estimate: great-circle distance × 1.22 with a 5 km minimum. It is not rail-route or chargeable distance; the BKG short-route fare override does not use it to select the fare band.

## Mock journey data (auth required)
| Method | Path | Description |
|---|---|---|
| GET | `/trains/search?from=PNBE&to=HWH&date=2026-10-22&mode=unreserved\|reserved` | `{ mock:true, notice, from, to, date, distanceKm, via[], trains[] }`. Trains are generated deterministically for route exploration; the unreserved booking UI does not use this endpoint or select an individual service. Reserved mode adds `classes[{code,label,fareRupees,availability}]`. |
| GET | `/trains/:number/running-status?from=&to=` | `{ status, notice }`: simulated live position (5-digit train number) |
| GET | `/pnr/samples` | `{ samples: string[] }` |
| GET | `/pnr/:pnr` | `{ status, notice }`: simulated PNR status. Sample PNRs: `2451837690`, `4120985563`, `8347201196`. PNRs starting with 0 or 9 return `404`. |

## Bookings (auth required, scoped to the current user)
| Method | Path | Body / query | Response |
|---|---|---|---|
| POST | `/bookings/unreserved` | `{ from, to, journeyDate, trainType, trainNumber?, adults, children }` | `201 { booking }` with status `PENDING_PAYMENT` (15-minute hold). `trainNumber` is optional; the current unreserved flow leaves it unset and applies the selected train-type fare to the route. |
| POST | `/bookings/platform` | `{ station, persons }` | `201 { booking }` |
| GET | `/bookings?scope=all\|active\|past&status=&type=&page=&pageSize=` | – | `{ bookings, meta }` |
| GET | `/bookings/:id` | – | `{ booking, payment }`; `payment` is `null` until a successful booking payment is persisted. |
| POST | `/bookings/:id/pay` | A payment object (see below) | `{ booking, txnRef, payment }` with the successful persisted transaction reference and sanitized metadata. A declined payment returns `402`. |
| POST | `/bookings/:id/cancel` | – | `{ booking, refundPaise, clerkagePaise }` |
| GET | `/bookings/:id/receipt.pdf` | – | A PDF receipt watermarked **DEMO ONLY — NOT VALID FOR TRAVEL** |

`booking` includes `{ id, bookingRef ("DEMO-UTS-XXXXXXXX" / "DEMO-PF-XXXXXXXX"), type, status, source, destination, journeyDate, trainType, trainNumber, adults, children, passengers, distanceKm, fare, totalPaise, paymentMethod, qrPayload, holdExpiresAt, validFrom, validUntil, validityRule, paidAt, cancelledAt, refundPaise, createdAt, cancellable, demoWarning }`. `validityRule` is derived from the server's current demo rules; the actual `validFrom` and `validUntil` timestamps are returned separately.

A non-null `payment` includes `{ txnRef, method, createdAt, instrument, vpa, last4 }` from a successful persisted `BOOKING_PAYMENT` transaction. `vpa` is already masked by the sandbox, and unavailable metadata fields are `null`. No failed payment is presented as the booking's payment reference.

Status lifecycle: `PENDING_PAYMENT` → `CONFIRMED` → `CANCELLED`. An unpaid hold becomes `EXPIRED` after 15 minutes.
Cancellation is allowed only for confirmed **unreserved** tickets that are still valid. The refund is the total minus ₹15 demo clerkage per passenger, credited to the demo wallet.

The `qrPayload` begins with `RAILWAYONE-PRO-DEMO|DEMO ONLY — NOT VALID FOR TRAVEL|…` and carries a demo HMAC tag. It is **not** a travel credential.

### Simulated payment object
```jsonc
{ "method": "WALLET" }
{ "method": "DEMO_UPI",  "upiId": "success@demoupi" }      // IDs starting with "fail" are declined; must end in @demoupi
{ "method": "DEMO_CARD", "cardNumber": "4111111111111111", "expiry": "12/30", "cvv": "123" }
```

Test cards: `4111 1111 1111 1111` and `5555 5555 5555 4444` succeed, and `4000 0000 0000 0002` is declined.
The server checks the Luhn digit, expiry (MM/YY, not in the past) and a 3-digit CVV. Only the last 4 digits are stored, and the CVV is never stored.
A malformed instrument (bad Luhn digit, expired card, non-`@demoupi` UPI ID) returns `400 VALIDATION_ERROR` with `fields[0].field = "payment"`. A simulated decline returns `402 PAYMENT_FAILED`, and a `FAILED` transaction is recorded.

## Wallet, profile, notifications, support (auth required)
| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/wallet?type=&page=&pageSize=` | – | `{ balancePaise, transactions[], meta }` |
| POST | `/wallet/topup` | `{ amountRupees (100–10000), payment }` (`WALLET` not allowed; max balance ₹20,000) | `{ balancePaise, txnRef }` |
| PATCH | `/me` | `{ name?, phone?\|null, preferences?{language,notifyBookings,notifyOffers,defaultTrainType,paperlessTicket} }` | `{ user }` |
| POST | `/me/password` | `{ currentPassword, newPassword }` | `{ ok }`; revokes your other sessions |
| GET | `/notifications?page=&pageSize=` | – | `{ notifications, unread, meta }` |
| POST | `/notifications/:id/read` | – | `{ ok }` |
| POST | `/notifications/read-all` | – | `{ ok }` |
| GET | `/support/requests` | – | `{ requests }` |
| POST | `/support/requests` | `{ category: BOOKING\|PAYMENT\|REFUND\|ACCOUNT\|FEEDBACK\|OTHER, subject, message }` | `201 { request }` |

## Admin (role `ADMIN`; other users get `403`)
| Method | Path | Filters | Notes |
|---|---|---|---|
| GET | `/admin/stats` | – | User, booking, revenue and transaction aggregates; 14-day daily series; top routes; error count for the last 24h |
| GET | `/admin/users` | `q, role, disabled, page, pageSize` | |
| PATCH | `/admin/users/:id` | Body `{ disabled }` | Revokes the user's sessions; you can't disable yourself |
| GET | `/admin/bookings` | `q` (ref, email or station code), `status, type` | |
| GET | `/admin/transactions` | `q, type, status, method` | |
| GET | `/admin/stations` | `q, zone, active, popular` | Also returns `zones[]` |
| POST | `/admin/stations` | Body `{ code, name, city, state, zone, lat, lng, isPopular?, isActive? }` | Invalidates the station cache |
| PATCH | `/admin/stations/:id` | Any field except `code` | |
| GET | `/admin/health` | – | Database latency, uptime, memory, load, migrations, station cache, pending holds |
| GET | `/admin/errors` | `q, level (error\|warn), source (server\|web)` | |
| GET | `/admin/audit` | `q, action` | Audit trail of logins, bookings, payments, cancellations and admin actions |

## Quick curl session
```bash
H='-H Content-Type:application/json -H X-RW1-Client:web'
curl -c jar -s $H -X POST localhost:4000/api/auth/login -d '{"email":"demo@railwayone.dev","password":"Demo@12345"}'
B=$(curl -b jar -s $H -X POST localhost:4000/api/bookings/platform -d '{"station":"PNBE","persons":1}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).booking.id')
curl -b jar -s $H -X POST localhost:4000/api/bookings/$B/pay -d '{"method":"DEMO_UPI","upiId":"success@demoupi"}'
```
