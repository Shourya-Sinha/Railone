/**
 * End-to-end API tests against a real PostgreSQL database (run `npm run db:migrate && npm run db:seed` first).
 * Each run registers fresh, uniquely-named users so it can be repeated safely.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';

const HAS_DB = !!process.env.DATABASE_URL && !!process.env.SESSION_SECRET;
const d = HAS_DB ? describe : describe.skip;

let app: Express;
const H = { 'X-RW1-Client': 'test', 'Content-Type': 'application/json' };
const runId = Date.now().toString(36);

function istToday(offset = 0) {
  const s = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const dt = new Date(`${s}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + offset);
  return dt.toISOString().slice(0, 10);
}

async function register(tag: string) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').set(H).send({ name: `Test ${tag}`, email: `t-${tag}-${runId}@example.test`, password: 'Passw0rd!x' });
  expect(res.status).toBe(201);
  return agent;
}

d('RailwayOne Pro API', () => {
  beforeAll(async () => {
    const mod = await import('../../src/app.js');
    app = mod.createApp();
  });

  describe('auth & security', () => {
    it('reports health', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ status: 'ok', demo: true });
    });

    it('rejects state-changing requests without the client header (CSRF guard)', async () => {
      const res = await request(app).post('/api/auth/login').send({ email: 'a@b.co', password: 'x' });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('returns consistent validation errors', async () => {
      const res = await request(app).post('/api/auth/register').set(H).send({ name: 'A', email: 'nope', password: 'short' });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details.fields.map((f: { field: string }) => f.field)).toEqual(expect.arrayContaining(['name', 'email', 'password']));
      expect(res.body.error.requestId).toBeTruthy();
    });

    it('registers with hashed password + welcome credits and sets an httpOnly session cookie', async () => {
      const res = await request(app).post('/api/auth/register').set(H).send({ name: 'Cookie Test', email: `cookie-${runId}@example.test`, password: 'Passw0rd!x' });
      expect(res.status).toBe(201);
      expect(res.body.user.walletBalancePaise).toBe(50_000);
      expect(res.body.user.passwordHash).toBeUndefined();
      const cookie = String(res.headers['set-cookie']);
      expect(cookie).toMatch(/rw1_session=/);
      expect(cookie).toMatch(/HttpOnly/i);
      expect(cookie).toMatch(/SameSite=Lax/i);
    });

    it('rejects bad credentials without revealing which part was wrong', async () => {
      const res = await request(app).post('/api/auth/login').set(H).send({ email: `nobody-${runId}@example.test`, password: 'whatever1' });
      expect(res.status).toBe(401);
      expect(res.body.error.message).toBe('Incorrect email or password');
    });

    it('registers and signs in a phone account with mPIN, then resets it using an OTP', async () => {
      const phone = `9${String(Date.now()).slice(-9)}`;
      const otpResponse = await request(app).post('/api/auth/otp/request').set(H).send({ phone, purpose: 'REGISTER' });
      expect(otpResponse.status).toBe(202);
      expect(otpResponse.body.testOtp).toMatch(/^\d{6}$/);

      const agent = request.agent(app);
      const registered = await agent.post('/api/auth/register-phone').set(H).send({ name: 'Phone User', phone, otp: otpResponse.body.testOtp, mpin: '246810' });
      expect(registered.status).toBe(201);
      expect(registered.body.user).toMatchObject({ phone, email: null, mpinEnabled: true, walletBalancePaise: 50_000 });
      expect(registered.body.user.mpinHash).toBeUndefined();
      expect((await agent.patch('/api/me').set(H).send({ phone: '9876543211' })).status).toBe(400);

      expect((await agent.post('/api/auth/login-mpin').set(H).send({ phone, mpin: '246811' })).status).toBe(401);
      const signIn = await agent.post('/api/auth/login-mpin').set(H).send({ phone, mpin: '246810' });
      expect(signIn.status).toBe(200);
      expect((await agent.get('/api/auth/me')).body.user.phone).toBe(phone);

      const resetOtp = await request(app).post('/api/auth/otp/request').set(H).send({ phone, purpose: 'RESET_MPIN' });
      const reset = await request(app).post('/api/auth/mpin/reset').set(H).send({ phone, otp: resetOtp.body.testOtp, mpin: '135790' });
      expect(reset.status).toBe(200);
      expect((await request(app).post('/api/auth/login-mpin').set(H).send({ phone, mpin: '246810' })).status).toBe(401);
      expect((await request(app).post('/api/auth/login-mpin').set(H).send({ phone, mpin: '135790' })).status).toBe(200);
    });

    it('requires authentication for protected routes', async () => {
      expect((await request(app).get('/api/bookings')).status).toBe(401);
      expect((await request(app).get('/api/wallet')).status).toBe(401);
    });

    it('enforces role-based access control on admin routes', async () => {
      const user = await register('rbac');
      expect((await user.get('/api/admin/stats')).status).toBe(403);

      const admin = request.agent(app);
      const login = await admin.post('/api/auth/login').set(H).send({ email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD });
      expect(login.status).toBe(200);
      expect(login.body.user.role).toBe('ADMIN');
      const stats = await admin.get('/api/admin/stats');
      expect(stats.status).toBe(200);
      expect(stats.body.users.total).toBeGreaterThan(0);
      const stations = await admin.get('/api/admin/stations?q=patna&page=1&pageSize=5');
      expect(stations.body.stations.length).toBeGreaterThan(0);
      expect(stations.body.meta).toMatchObject({ page: 1, pageSize: 5 });
    });
  });

  describe('stations', () => {
    it('autocompletes by name and code', async () => {
      const res = await request(app).get('/api/stations?q=howrah');
      expect(res.body.results[0]).toMatchObject({ code: 'HWH', name: 'Howrah Junction' });
    });
    it('returns an empty result for unknown stations', async () => {
      const res = await request(app).get('/api/stations?q=qwertyuiop');
      expect(res.status).toBe(200);
      expect(res.body.results).toEqual([]);
    });
    it('404s on unknown station code', async () => {
      expect((await request(app).get('/api/stations/ZZZZ')).status).toBe(404);
    });
  });

  describe('unreserved booking flow', () => {
    it('validates journeys server-side', async () => {
      const a = await register('validate');
      const same = await a.post('/api/bookings/unreserved').set(H).send({ from: 'PNBE', to: 'PNBE', journeyDate: istToday(), trainType: 'EXPRESS', adults: 1, children: 0 });
      expect(same.status).toBe(422);
      expect(same.body.error.code).toBe('INVALID_JOURNEY');

      const unknown = await a.post('/api/bookings/unreserved').set(H).send({ from: 'PNBE', to: 'ZZZZ', journeyDate: istToday(), trainType: 'EXPRESS', adults: 1, children: 0 });
      expect(unknown.status).toBe(422);
      expect(unknown.body.error.message).toContain('ZZZZ');

      const tooFar = await a.post('/api/bookings/unreserved').set(H).send({ from: 'PNBE', to: 'GAYA', journeyDate: istToday(2), trainType: 'EXPRESS', adults: 1, children: 0 });
      expect(tooFar.status).toBe(422);

      const kidsOnly = await a.post('/api/bookings/unreserved').set(H).send({ from: 'PNBE', to: 'GAYA', journeyDate: istToday(), trainType: 'EXPRESS', adults: 0, children: 2 });
      expect(kidsOnly.status).toBe(422);
    });

    it('books, simulates payment, issues a DEMO ticket, and cancels with refund', async () => {
      const a = await register('flow');
      const localExpress = await a.post('/api/fares/quote').set(H).send({ type: 'UNRESERVED', from: 'BKG', to: 'PNBE', journeyDate: istToday(), trainType: 'EXPRESS', adults: 1, children: 0 });
      expect(localExpress.status).toBe(200);
      expect(localExpress.body.quote.perAdultPaise).toBe(3500);
      expect(localExpress.body.quote.fareNote).toContain('no digital-booking discount is modeled');

      const bkgBooking = await a.post('/api/bookings/unreserved').set(H).send({
        from: 'BKG', to: 'PNBE', journeyDate: istToday(), trainType: 'EXPRESS', adults: 1, children: 0,
      });
      expect(bkgBooking.status).toBe(201);
      expect(bkgBooking.body.booking.totalPaise).toBe(localExpress.body.quote.totalPaise);

      const body = { from: 'PNBE', to: 'HWH', journeyDate: istToday(), trainType: 'EXPRESS', adults: 2, children: 1 };
      const quote = await a.post('/api/fares/quote').set(H).send({ type: 'UNRESERVED', ...body });
      expect(quote.status).toBe(200);

      // Client-supplied price fields are ignored; the server computes the fare.
      const created = await a.post('/api/bookings/unreserved').set(H).send({ ...body, totalPaise: 1 });
      expect(created.status).toBe(201);
      const b = created.body.booking;
      expect(b.status).toBe('PENDING_PAYMENT');
      expect(b.bookingRef).toMatch(/^DEMO-UTS-[A-Z0-9]{8}$/);
      expect(b.totalPaise).toBe(quote.body.quote.totalPaise);
      expect(b.qrPayload).toBeNull();
      const pendingDetails = await a.get(`/api/bookings/${b.id}`);
      expect(pendingDetails.body.payment).toBeNull();

      const declined = await a.post(`/api/bookings/${b.id}/pay`).set(H).send({ method: 'DEMO_UPI', upiId: 'fail@demoupi' });
      expect(declined.status).toBe(402);
      expect(declined.body.error.code).toBe('PAYMENT_FAILED');

      const badCard = await a.post(`/api/bookings/${b.id}/pay`).set(H).send({ method: 'DEMO_CARD', cardNumber: '4242424242424242', expiry: '12/30', cvv: '123' });
      expect(badCard.status).toBe(400);

      const paid = await a.post(`/api/bookings/${b.id}/pay`).set(H).send({ method: 'WALLET' });
      expect(paid.status).toBe(200);
      expect(paid.body.booking.status).toBe('CONFIRMED');
      expect(paid.body.booking.demoWarning).toBe('DEMO ONLY — NOT VALID FOR TRAVEL');
      expect(paid.body.booking.qrPayload).toContain('NOT VALID FOR TRAVEL');
      expect(paid.body.txnRef).toMatch(/^DTXN/);
      expect(paid.body.payment).toMatchObject({ txnRef: paid.body.txnRef, method: 'WALLET', instrument: 'RailwayOne demo wallet' });
      expect(paid.body.booking.validityRule).toContain('end of the journey date');
      const details = await a.get(`/api/bookings/${b.id}`);
      expect(details.status).toBe(200);
      expect(details.body.payment).toMatchObject({ txnRef: paid.body.txnRef, method: 'WALLET' });

      const wallet = await a.get('/api/wallet');
      expect(wallet.body.balancePaise).toBe(50_000 - b.totalPaise);
      expect(wallet.body.transactions.map((t: { status: string }) => t.status)).toEqual(expect.arrayContaining(['SUCCESS', 'FAILED']));

      const again = await a.post(`/api/bookings/${b.id}/pay`).set(H).send({ method: 'WALLET' });
      expect(again.status).toBe(409);

      const pdf = await a.get(`/api/bookings/${b.id}/receipt.pdf`);
      expect(pdf.status).toBe(200);
      expect(pdf.headers['content-type']).toBe('application/pdf');

      const cancelled = await a.post(`/api/bookings/${b.id}/cancel`).set(H);
      expect(cancelled.status).toBe(200);
      expect(cancelled.body.booking.status).toBe('CANCELLED');
      expect(cancelled.body.refundPaise).toBe(b.totalPaise - 3 * 1500);
      const wallet2 = await a.get('/api/wallet');
      expect(wallet2.body.balancePaise).toBe(50_000 - b.totalPaise + cancelled.body.refundPaise);

      expect((await a.post(`/api/bookings/${b.id}/cancel`).set(H)).status).toBe(409);

      const notes = await a.get('/api/notifications');
      expect(notes.body.notifications.map((n: { kind: string }) => n.kind)).toEqual(expect.arrayContaining(['BOOKING_CONFIRMED', 'BOOKING_CANCELLED']));
    });

    it('applies the displayed 3% discount to unreserved UPI/card payments only', async () => {
      const a = await register('payment-discount');
      const created = await a.post('/api/bookings/unreserved').set(H).send({
        from: 'BKG', to: 'PNBE', journeyDate: istToday(), trainType: 'ORDINARY', adults: 1, children: 0,
      });
      expect(created.status).toBe(201);
      expect(created.body.booking.totalPaise).toBe(1000);

      const paid = await a.post(`/api/bookings/${created.body.booking.id}/pay`).set(H).send({ method: 'DEMO_UPI', upiId: 'success@demoupi' });
      expect(paid.status).toBe(200);
      expect(paid.body.booking.totalPaise).toBe(970);
      expect(paid.body.booking.fare).toMatchObject({ paymentDiscountPercent: 3, paymentDiscountPaise: 30, totalPaise: 970 });
      const wallet = await a.get('/api/wallet?type=BOOKING_PAYMENT&pageSize=10');
      expect(wallet.body.transactions[0]).toMatchObject({ amountPaise: 970, meta: { discountPercent: '3', discountPaise: '30' } });
    });

    it('rejects wallet payment when balance is insufficient', async () => {
      const a = await register('poor');
      const created = await a.post('/api/bookings/unreserved').set(H).send({ from: 'NDLS', to: 'MAS', journeyDate: istToday(), trainType: 'SUPERFAST', adults: 4, children: 0 });
      expect(created.status).toBe(201);
      expect(created.body.booking.totalPaise).toBeGreaterThan(50_000);
      const res = await a.post(`/api/bookings/${created.body.booking.id}/pay`).set(H).send({ method: 'WALLET' });
      expect(res.status).toBe(402);
      expect(res.body.error.code).toBe('INSUFFICIENT_BALANCE');
      const ok = await a.post(`/api/bookings/${created.body.booking.id}/pay`).set(H).send({ method: 'DEMO_CARD', cardNumber: '4111 1111 1111 1111', expiry: '12/30', cvv: '123' });
      expect(ok.status).toBe(200);
      expect((await a.get('/api/wallet')).body.balancePaise).toBe(50_000);
    });

    it('keeps bookings private to their owner', async () => {
      const owner = await register('owner');
      const other = await register('other');
      const created = await owner.post('/api/bookings/platform').set(H).send({ station: 'PNBE', persons: 2 });
      expect(created.status).toBe(201);
      expect((await other.get(`/api/bookings/${created.body.booking.id}`)).status).toBe(404);
      expect((await other.post(`/api/bookings/${created.body.booking.id}/pay`).set(H).send({ method: 'WALLET' })).status).toBe(404);
    });

    it('replays offline-capable mutations idempotently and rejects key reuse with a different request', async () => {
      const a = await register('offline-idempotency');
      const key = '9db91540-03a3-4c09-ae85-a850cc12be9c';
      const body = { from: 'BKG', to: 'PNBE', journeyDate: istToday(), trainType: 'EXPRESS', adults: 1, children: 0 };

      const [first, concurrentRetry] = await Promise.all([
        a.post('/api/bookings/unreserved').set(H).set('Idempotency-Key', key).send(body),
        a.post('/api/bookings/unreserved').set(H).set('Idempotency-Key', key).send(body),
      ]);
      expect(first.status).toBe(201);
      expect(concurrentRetry.status).toBe(201);
      expect(concurrentRetry.body.booking.id).toBe(first.body.booking.id);
      expect((await a.get('/api/bookings?pageSize=20')).body.meta.total).toBe(1);

      const reused = await a.post('/api/bookings/unreserved').set(H).set('Idempotency-Key', key).send({ ...body, adults: 2 });
      expect(reused.status).toBe(409);
      expect(reused.body.error.code).toBe('CONFLICT');

      const profileKey = '80879139-7f1e-40f2-8d5a-7cc174ed15ed';
      const profileBody = { name: 'Offline Profile', preferences: { notifyOffers: true } };
      const profileFirst = await a.patch('/api/me').set(H).set('Idempotency-Key', profileKey).send(profileBody);
      const profileRetry = await a.patch('/api/me').set(H).set('Idempotency-Key', profileKey).send(profileBody);
      expect(profileFirst.status).toBe(200);
      expect(profileRetry.body.user).toEqual(profileFirst.body.user);
      expect((await a.patch('/api/me').set(H).set('Idempotency-Key', profileKey).send({ ...profileBody, name: 'Different name' })).status).toBe(409);

      const paid = await a.post(`/api/bookings/${first.body.booking.id}/pay`).set(H).send({ method: 'DEMO_UPI', upiId: 'success@demoupi' });
      expect(paid.status).toBe(200);
      const cancellationKey = '6cdb3429-d918-4336-b8a2-2d1cb1e6b981';
      const cancellation = await a.post(`/api/bookings/${first.body.booking.id}/cancel`).set(H).set('Idempotency-Key', cancellationKey);
      const cancellationRetry = await a.post(`/api/bookings/${first.body.booking.id}/cancel`).set(H).set('Idempotency-Key', cancellationKey);
      expect(cancellation.status).toBe(200);
      expect(cancellationRetry.body).toEqual(cancellation.body);
      const refunds = await a.get('/api/wallet?type=REFUND&pageSize=20');
      expect(refunds.body.transactions).toHaveLength(1);
      expect((await a.get('/api/wallet')).body.balancePaise).toBe(50_000 + cancellation.body.refundPaise);
    });

    it('issues non-cancellable platform tickets', async () => {
      const a = await register('platform');
      const created = await a.post('/api/bookings/platform').set(H).send({ station: 'PNBE', persons: 3 });
      expect(created.body.booking.totalPaise).toBe(3000);
      expect(created.body.booking.bookingRef).toMatch(/^DEMO-PF-/);
      const paid = await a.post(`/api/bookings/${created.body.booking.id}/pay`).set(H).send({ method: 'DEMO_UPI', upiId: 'success@demoupi' }).expect(200);
      const details = await a.get(`/api/bookings/${created.body.booking.id}`);
      expect(details.body.payment).toMatchObject({ txnRef: paid.body.txnRef, method: 'DEMO_UPI', vpa: 'su***@demoupi' });
      expect(details.body.booking.totalPaise).toBe(3000);
      expect(details.body.booking.fare.paymentDiscountPaise).toBeUndefined();
      expect(details.body.booking.validityRule).toContain('2 hours from payment');
      const cancel = await a.post(`/api/bookings/${created.body.booking.id}/cancel`).set(H);
      expect(cancel.status).toBe(409);
      expect((await a.post('/api/bookings/platform').set(H).send({ station: 'PNBE', persons: 5 })).status).toBe(400);
    });
  });

  describe('wallet, PNR, running status', () => {
    it('tops up via sandbox instruments with limits', async () => {
      const a = await register('topup');
      const ok = await a.post('/api/wallet/topup').set(H).send({ amountRupees: 1000, payment: { method: 'DEMO_UPI', upiId: 'success@demoupi' } });
      expect(ok.status).toBe(200);
      expect(ok.body.balancePaise).toBe(150_000);
      expect((await a.post('/api/wallet/topup').set(H).send({ amountRupees: 50, payment: { method: 'DEMO_UPI', upiId: 'success@demoupi' } })).status).toBe(400);
      expect((await a.post('/api/wallet/topup').set(H).send({ amountRupees: 500, payment: { method: 'WALLET' } })).status).toBe(400);
    });

    it('serves mock PNR and running status with validation', async () => {
      const a = await register('pnr');
      expect((await a.get('/api/pnr/123')).status).toBe(400);
      expect((await a.get('/api/pnr/0000000000')).status).toBe(404);
      const ok = await a.get('/api/pnr/2451837690');
      expect(ok.status).toBe(200);
      expect(ok.body.status.mock).toBe(true);
      expect((await a.get('/api/trains/12ab3/running-status')).status).toBe(400);
      const rs = await a.get('/api/trains/12345/running-status');
      expect(rs.status).toBe(200);
      expect(rs.body.status.stops.length).toBeGreaterThanOrEqual(2);
    });

    it('returns reserved search results with class availability', async () => {
      const a = await register('reserved');
      const res = await a.get(`/api/trains/search?from=NDLS&to=HWH&date=${istToday(3)}&mode=reserved`);
      expect(res.status).toBe(200);
      expect(res.body.mock).toBe(true);
      for (const t of res.body.trains) expect(t.classes.length).toBeGreaterThan(0);
    });
  });
});
