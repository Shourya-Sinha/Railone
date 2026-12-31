import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { ApiError } from '@/lib/api';
import { safeNext } from '@/lib/safeNext';
import { Button } from '@/components/ui/Button';
import { Checkbox, TextField } from '@/components/ui/Field';
import { Alert } from '@/components/ui/feedback';
import { AuthLayout } from './AuthLayout';

const phonePattern = /^[6-9]\d{9}$/;
const pinPattern = /^\d{6}$/;

export function RegisterPage() {
  const { requestPhoneOtp, registerPhone } = useAuth();
  const toast = useToast();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [mpin, setMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);

  const changePhone = (value: string) => {
    const nextPhone = value.replace(/\D/g, '').slice(0, 10);
    if (nextPhone !== phone) {
      setOtpRequested(false);
      setOtp(''); setMpin(''); setConfirmMpin(''); setStatus('');
    }
    setPhone(nextPhone);
  };

  const sendOtp = async () => {
    const nextErrors: Record<string, string> = {};
    if (name.trim().length < 2) nextErrors.name = 'Enter your full name';
    if (!phonePattern.test(phone)) nextErrors.phone = 'Enter a valid 10-digit mobile number';
    setErrors(nextErrors);
    setFormError('');
    setStatus('');
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    try {
      await requestPhoneOtp(phone, 'REGISTER');
      setOtpRequested(true);
      setStatus('Demo OTP generated. Check the API server terminal. SMS delivery is not configured; the code expires in five minutes.');
    } catch (reason) {
      setFormError(reason instanceof ApiError ? reason.message : 'Unable to request an OTP right now.');
    } finally {
      setLoading(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (name.trim().length < 2) nextErrors.name = 'Enter your full name';
    if (!phonePattern.test(phone)) nextErrors.phone = 'Enter a valid 10-digit mobile number';
    if (!otpRequested) nextErrors.otp = 'Request an OTP first';
    else if (!pinPattern.test(otp)) nextErrors.otp = 'Enter the six-digit OTP from the API server terminal';
    if (!pinPattern.test(mpin)) nextErrors.mpin = 'mPIN must be exactly six digits';
    if (mpin !== confirmMpin) nextErrors.confirmMpin = 'The mPIN entries do not match';
    if (!agree) nextErrors.agree = 'Please confirm this is a demo prototype';
    setErrors(nextErrors);
    setFormError('');
    setStatus('');
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    try {
      await registerPhone({ name: name.trim(), phone, otp, mpin });
      toast('Account created — ₹500 demo credits added');
      nav(safeNext(params.get('next')) ?? '/', { replace: true });
    } catch (reason) {
      if (reason instanceof ApiError) { setErrors(reason.fieldErrors); setFormError(reason.message); }
      else setFormError('Unable to register right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Create your RailOne account" subtitle="Verify your mobile number and set a secure six-digit mPIN.">
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && <Alert tone="error">{formError}</Alert>}
        {status && <Alert tone="info">{status}</Alert>}
        <TextField label="Full name" autoComplete="name" autoCapitalize="words" value={name} onChange={(event) => setName(event.target.value)} error={errors.name} placeholder="e.g. Priya Verma" />
        <TextField label="Mobile number" type="tel" inputMode="numeric" maxLength={10} autoComplete="tel-national" value={phone} onChange={(event) => changePhone(event.target.value)} error={errors.phone} placeholder="10-digit mobile number" />
        <Button type="button" variant="secondary" block loading={loading} disabled={!name.trim() || !phonePattern.test(phone)} onClick={() => void sendOtp()}>
          {otpRequested ? 'Resend demo OTP' : 'Send demo OTP'}
        </Button>
        {otpRequested && <>
          <TextField label="Six-digit OTP" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} error={errors.otp} placeholder="Enter the code shown in the API terminal" />
          <TextField label="Create six-digit mPIN" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={mpin} onChange={(event) => setMpin(event.target.value.replace(/\D/g, '').slice(0, 6))} error={errors.mpin} placeholder="Six digits" />
          <TextField label="Confirm mPIN" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={confirmMpin} onChange={(event) => setConfirmMpin(event.target.value.replace(/\D/g, '').slice(0, 6))} error={errors.confirmMpin} placeholder="Re-enter six digits" />
        </>}
        <Checkbox checked={agree} onChange={setAgree} error={errors.agree}>
          I understand RailOne is an independent <strong>demo prototype</strong>. Bookings and payments are simulated; no real ticket is issued.
        </Checkbox>
        <Button type="submit" block size="lg" loading={loading} disabled={!otpRequested || !pinPattern.test(otp) || !pinPattern.test(mpin) || mpin !== confirmMpin || !agree}>
          Verify OTP &amp; create account
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        Already registered? <Link to={`/sign-in${params.get('next') ? `?next=${encodeURIComponent(safeNext(params.get('next')) ?? '/')}` : ''}`} className="font-semibold text-brand-700 hover:underline">Sign in with mPIN</Link>
      </p>
      <p className="mt-3 text-center text-xs leading-relaxed text-slate-500">
        OTPs are printed only in the development API server terminal. Production sign-up stays disabled until an SMS provider is configured.
      </p>
    </AuthLayout>
  );
}
