import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { AppError } from '../lib/errors.js';
import { hashMpin, hashPassword, verifyMpin, verifyPassword } from '../lib/password.js';
import { parse } from '../middleware/validate.js';
import { authLimiter, mpinLimiter, otpLimiter } from '../middleware/rateLimit.js';
import { requireAuth } from '../middleware/auth.js';
import { createSession, destroySession, SESSION_COOKIE } from '../services/session.js';
import { issuePhoneOtp, verifyPhoneOtp } from '../services/phoneAuth.js';
import { audit, notify } from '../services/audit.js';

export const PasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

const PhoneSchema = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');
const MpinSchema = z.string().regex(/^\d{6}$/, 'mPIN must be exactly six digits');
const OtpCodeSchema = z.string().regex(/^\d{6}$/, 'Enter the six-digit OTP');

const RegisterSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(120),
  phone: PhoneSchema.optional().or(z.literal('').transform(() => undefined)),
  password: PasswordSchema,
});
const LoginSchema = z.object({
  email: z.string({ required_error: 'Email is required' }).trim().toLowerCase().email('Enter a valid email address'),
  password: z.string({ required_error: 'Password is required' }).min(1, 'Enter your password').max(128),
});
const OtpRequestSchema = z.object({ phone: PhoneSchema, purpose: z.enum(['REGISTER', 'RESET_MPIN']) });
const PhoneRegisterSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(80),
  phone: PhoneSchema,
  otp: OtpCodeSchema,
  mpin: MpinSchema,
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(120).optional().or(z.literal('').transform(() => undefined)),
});
const MpinLoginSchema = z.object({ phone: PhoneSchema, mpin: MpinSchema });
const MpinResetSchema = z.object({ phone: PhoneSchema, otp: OtpCodeSchema, mpin: MpinSchema });

export const userDTO = (u: { id: string; email: string | null; name: string; phone: string | null; passwordHash?: string | null; mpinHash?: string | null; role: string; walletBalancePaise: number; preferences: unknown; createdAt: Date }) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  phone: u.phone,
  mpinEnabled: Boolean(u.mpinHash),
  passwordEnabled: Boolean(u.passwordHash),
  role: u.role,
  walletBalancePaise: u.walletBalancePaise,
  preferences: u.preferences ?? {},
  createdAt: u.createdAt,
});

export const authRouter = Router();
const WELCOME_CREDIT_PAISE = 50_000; // ₹500 demo credits
const MPIN_MAX_FAILURES = 5;
const MPIN_WINDOW_MS = 15 * 60_000;
const MPIN_LOCK_MS = 15 * 60_000;
const mpinFailures = new Map<string, { failures: number; windowStartedAt: number; lockedUntil?: number }>();
const DUMMY_MPIN_HASH = hashMpin('000000');

function pruneMpinFailures(now: number) {
  for (const [phone, state] of mpinFailures) {
    if (state.lockedUntil ? state.lockedUntil <= now : state.windowStartedAt + MPIN_WINDOW_MS <= now) mpinFailures.delete(phone);
  }
}

async function finishRegistration(user: Awaited<ReturnType<typeof prisma.user.create>>, req: Parameters<typeof createSession>[1], res: Parameters<typeof createSession>[0]) {
  await prisma.transaction.create({
    data: { txnRef: `DTXNWELCOME${user.id.slice(-8).toUpperCase()}`, userId: user.id, type: 'WALLET_TOPUP', status: 'SUCCESS', method: 'WALLET', amountPaise: WELCOME_CREDIT_PAISE, balanceAfterPaise: WELCOME_CREDIT_PAISE, meta: { instrument: 'Welcome demo credits' } },
  });
  await notify(prisma, user.id, { kind: 'WELCOME', title: 'Welcome to RailwayOne Pro', body: 'Your demo account is ready with ₹500 of demo wallet credits. Remember: all tickets are DEMO ONLY.', link: '/' });
  await audit('USER_REGISTERED', 'User', { entityId: user.id, actorId: user.id, ip: req.ip });
  await createSession(res, req, user.id);
}

authRouter.post('/otp/request', authLimiter, otpLimiter, async (req, res) => {
  const body = parse(OtpRequestSchema, req.body);
  if (env.NODE_ENV === 'production') {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Phone OTP delivery is not configured. Configure an SMS provider before enabling phone registration in production.');
  }
  const code = issuePhoneOtp(body.phone, body.purpose);
  const response: { message: string; testOtp?: string } = {
    message: 'OTP generated. In development, check the API server terminal.',
  };
  // Tests can verify the flow without exposing an OTP in development or production API responses.
  if (env.NODE_ENV === 'test') response.testOtp = code;
  res.status(202).json(response);
});

authRouter.post('/register', authLimiter, async (req, res) => {
  const body = parse(RegisterSchema, req.body);
  const exists = await prisma.user.findUnique({ where: { email: body.email } });
  if (exists) throw new AppError(409, 'CONFLICT', 'An account with this email already exists', { fields: [{ field: 'email', message: 'Email already registered' }] });
  if (body.phone && await prisma.user.findUnique({ where: { phone: body.phone } })) {
    throw new AppError(409, 'CONFLICT', 'An account with this mobile number already exists', { fields: [{ field: 'phone', message: 'Mobile number already registered' }] });
  }
  const user = await prisma.user.create({
    data: { name: body.name, email: body.email, phone: body.phone ?? null, passwordHash: await hashPassword(body.password), walletBalancePaise: WELCOME_CREDIT_PAISE },
  });
  await finishRegistration(user, req, res);
  res.status(201).json({ user: userDTO(user) });
});

authRouter.post('/register-phone', authLimiter, async (req, res) => {
  const body = parse(PhoneRegisterSchema, req.body);
  if (env.NODE_ENV === 'production') {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Phone registration requires a configured SMS provider.');
  }
  if (!verifyPhoneOtp(body.phone, 'REGISTER', body.otp)) {
    throw new AppError(400, 'BAD_REQUEST', 'The OTP is invalid or expired. Request a new code and try again.');
  }
  if (await prisma.user.findUnique({ where: { phone: body.phone } })) {
    throw new AppError(409, 'CONFLICT', 'An account with this mobile number already exists', { fields: [{ field: 'phone', message: 'Mobile number already registered' }] });
  }
  if (body.email && await prisma.user.findUnique({ where: { email: body.email } })) {
    throw new AppError(409, 'CONFLICT', 'An account with this email already exists', { fields: [{ field: 'email', message: 'Email already registered' }] });
  }
  const user = await prisma.user.create({
    data: {
      name: body.name,
      email: body.email ?? null,
      phone: body.phone,
      passwordHash: null,
      mpinHash: await hashMpin(body.mpin),
      walletBalancePaise: WELCOME_CREDIT_PAISE,
    },
  });
  await finishRegistration(user, req, res);
  res.status(201).json({ user: userDTO(user) });
});

authRouter.post('/login', authLimiter, async (req, res) => {
  const body = parse(LoginSchema, req.body);
  const user = await prisma.user.findUnique({ where: { email: body.email } });
  // Always run a hash comparison to reduce user-enumeration timing differences.
  const ok = await verifyPassword(body.password, user?.passwordHash ?? 'scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA');
  if (!user || !user.passwordHash || !ok) {
    await audit('LOGIN_FAILED', 'User', { entityId: user?.id, ip: req.ip, meta: { email: body.email } });
    throw new AppError(401, 'UNAUTHENTICATED', 'Incorrect email or password');
  }
  if (user.disabled) throw new AppError(403, 'FORBIDDEN', 'This demo account has been disabled by an administrator');
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(res, req, user.id);
  await audit('LOGIN', 'User', { entityId: user.id, actorId: user.id, ip: req.ip });
  res.json({ user: userDTO(user) });
});

authRouter.post('/login-mpin', mpinLimiter, async (req, res) => {
  const body = parse(MpinLoginSchema, req.body);
  const now = Date.now();
  pruneMpinFailures(now);
  const current = mpinFailures.get(body.phone);
  if (current?.lockedUntil && current.lockedUntil > now) {
    throw new AppError(429, 'RATE_LIMITED', 'Too many incorrect mPIN attempts. Try again in 15 minutes.');
  }

  const user = await prisma.user.findUnique({ where: { phone: body.phone } });
  const storedHash = user?.mpinHash ?? await DUMMY_MPIN_HASH;
  const valid = await verifyMpin(body.mpin, storedHash);
  if (!user || !user.mpinHash || !valid) {
    const previous = mpinFailures.get(body.phone);
    const windowStartedAt = previous?.windowStartedAt ?? now;
    const failures = (previous && previous.windowStartedAt + MPIN_WINDOW_MS > now ? previous.failures : 0) + 1;
    const lockedUntil = failures >= MPIN_MAX_FAILURES ? now + MPIN_LOCK_MS : undefined;
    mpinFailures.set(body.phone, { failures, windowStartedAt, lockedUntil });
    await audit('LOGIN_FAILED', 'User', { entityId: user?.id, ip: req.ip, meta: { method: 'MPIN', phoneLast4: body.phone.slice(-4) } });
    if (lockedUntil) throw new AppError(429, 'RATE_LIMITED', 'Too many incorrect mPIN attempts. Try again in 15 minutes.');
    throw new AppError(401, 'UNAUTHENTICATED', 'Incorrect mobile number or mPIN');
  }
  if (user.disabled) throw new AppError(403, 'FORBIDDEN', 'This demo account has been disabled by an administrator');

  mpinFailures.delete(body.phone);
  const updated = await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(res, req, user.id);
  await audit('LOGIN', 'User', { entityId: user.id, actorId: user.id, ip: req.ip, meta: { method: 'MPIN' } });
  res.json({ user: userDTO(updated) });
});

authRouter.post('/mpin/reset', authLimiter, otpLimiter, mpinLimiter, async (req, res) => {
  const body = parse(MpinResetSchema, req.body);
  if (env.NODE_ENV === 'production') {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'mPIN reset requires a configured SMS provider.');
  }
  const user = await prisma.user.findUnique({ where: { phone: body.phone } });
  if (!user || !verifyPhoneOtp(body.phone, 'RESET_MPIN', body.otp)) {
    throw new AppError(400, 'BAD_REQUEST', 'The OTP is invalid or expired. Request a new code and try again.');
  }
  await prisma.user.update({ where: { id: user.id }, data: { mpinHash: await hashMpin(body.mpin) } });
  mpinFailures.delete(body.phone);
  await audit('MPIN_RESET', 'User', { entityId: user.id, actorId: user.id, ip: req.ip });
  res.json({ ok: true });
});

authRouter.post('/logout', async (req, res) => {
  await destroySession(res, req.cookies?.[SESSION_COOKIE]);
  res.json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  const unread = await prisma.notification.count({ where: { userId: user.id, read: false } });
  res.json({ user: userDTO(user), unreadNotifications: unread });
});
