import crypto from 'node:crypto';
import { env } from '../config/env.js';

export type OtpPurpose = 'REGISTER' | 'RESET_MPIN';

const OTP_TTL_MS = 5 * 60_000;
const OTP_MAX_ATTEMPTS = 5;
interface OtpChallenge {
  digest: string;
  expiresAt: number;
  attempts: number;
}

const challenges = new Map<string, OtpChallenge>();
const challengeKey = (phone: string, purpose: OtpPurpose) => `${purpose}:${phone}`;
const digestOtp = (phone: string, purpose: OtpPurpose, code: string) =>
  crypto.createHmac('sha256', env.SESSION_SECRET).update(`${purpose}:${phone}:${code}`).digest();

function pruneExpiredChallenges(now: number) {
  for (const [key, challenge] of challenges) {
    if (challenge.expiresAt <= now) challenges.delete(key);
  }
}

function maskPhone(phone: string) {
  return `${'*'.repeat(Math.max(0, phone.length - 4))}${phone.slice(-4)}`;
}

/** Create a short-lived, single-use OTP. Development displays it only in the API terminal. */
export function issuePhoneOtp(phone: string, purpose: OtpPurpose, now = Date.now()): string {
  pruneExpiredChallenges(now);
  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
  challenges.set(challengeKey(phone, purpose), {
    digest: digestOtp(phone, purpose, code).toString('hex'),
    expiresAt: now + OTP_TTL_MS,
    attempts: 0,
  });
  if (env.NODE_ENV === 'development') {
    console.info(`[DEV-ONLY OTP] purpose=${purpose} phone=${maskPhone(phone)} code=${code} expires_in=5m`);
  }
  return code;
}

/** Validate and consume a matching code; invalid attempts are capped and challenges expire. */
export function verifyPhoneOtp(phone: string, purpose: OtpPurpose, code: string, now = Date.now()): boolean {
  pruneExpiredChallenges(now);
  const key = challengeKey(phone, purpose);
  const challenge = challenges.get(key);
  if (!challenge || challenge.expiresAt <= now || challenge.attempts >= OTP_MAX_ATTEMPTS) {
    challenges.delete(key);
    return false;
  }

  const actual = digestOtp(phone, purpose, code);
  const expected = Buffer.from(challenge.digest, 'hex');
  const matches = actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  if (!matches) {
    challenge.attempts += 1;
    if (challenge.attempts >= OTP_MAX_ATTEMPTS) challenges.delete(key);
    else challenges.set(key, challenge);
    return false;
  }

  challenges.delete(key);
  return true;
}
