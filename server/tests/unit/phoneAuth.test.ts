import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/config/env.js', () => ({ env: { SESSION_SECRET: 'unit-test-secret-for-otp-hmac-which-is-long-enough', NODE_ENV: 'test' } }));

import { issuePhoneOtp, verifyPhoneOtp } from '../../src/services/phoneAuth.js';

describe('development phone OTP challenges', () => {
  it('binds an OTP to its phone and purpose, then consumes it once', () => {
    const phone = '9876501001';
    const issued = issuePhoneOtp(phone, 'REGISTER', 10_000);

    expect(verifyPhoneOtp(phone, 'RESET_MPIN', issued, 10_001)).toBe(false);
    expect(verifyPhoneOtp('9876501002', 'REGISTER', issued, 10_001)).toBe(false);
    expect(verifyPhoneOtp(phone, 'REGISTER', issued, 10_001)).toBe(true);
    expect(verifyPhoneOtp(phone, 'REGISTER', issued, 10_002)).toBe(false);
  });

  it('expires challenges and allows at most five incorrect attempts', () => {
    const expiryPhone = '9876501003';
    const expired = issuePhoneOtp(expiryPhone, 'REGISTER', 20_000);
    expect(verifyPhoneOtp(expiryPhone, 'REGISTER', expired, 20_000 + 5 * 60_000)).toBe(false);

    const lockedPhone = '9876501004';
    const code = issuePhoneOtp(lockedPhone, 'RESET_MPIN', 30_000);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect(verifyPhoneOtp(lockedPhone, 'RESET_MPIN', '000000', 30_001 + attempt)).toBe(false);
    }
    expect(verifyPhoneOtp(lockedPhone, 'RESET_MPIN', code, 30_010)).toBe(false);
  });
});
