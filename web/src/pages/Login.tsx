import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Fingerprint, ScanFace, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { safeNext } from '@/lib/safeNext';
import { ApiError } from '@/lib/api';
import { AuthBrand } from '@/components/AuthBrand';
import { Alert } from '@/components/ui/feedback';
import { Button } from '@/components/ui/Button';

const phonePattern = /^[6-9]\d{9}$/;
const pinPattern = /^\d{6}$/;

function PinSlots({ id, label, value, onChange, disabled = false }: { id: string; label: string; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  return (
    <div className="relative mx-auto w-full max-w-[520px] focus-within:rounded-2xl focus-within:ring-4 focus-within:ring-sky-200">
      <input
        id={id}
        aria-label={label}
        inputMode="numeric"
        autoComplete="current-password"
        type="password"
        maxLength={6}
        pattern="[0-9]*"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, 6))}
        className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0 disabled:cursor-not-allowed"
      />
      <div aria-hidden="true" className="grid grid-cols-6 gap-2.5 sm:gap-3">
        {Array.from({ length: 6 }, (_, index) => (
          <span key={index} className={`flex aspect-square min-h-11 items-center justify-center rounded-[15px] border-2 bg-white text-2xl font-semibold text-[#172b59] shadow-[0_2px_5px_rgba(42,105,129,0.04)] transition-colors sm:rounded-[18px] ${value[index] ? 'border-sky-400' : 'border-[#b7dfe8]'}`}>
            {value[index] ? '•' : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

export function LoginPage() {
  const { loginMpin, requestPhoneOtp, resetMpin, rememberedAccount } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next')) ?? '/';
  const [differentUser, setDifferentUser] = useState(!rememberedAccount);
  const [phone, setPhone] = useState(rememberedAccount?.phone ?? '');
  const [mpin, setMpin] = useState('');
  const [mode, setMode] = useState<'LOGIN' | 'RESET'>('LOGIN');
  const [otp, setOtp] = useState('');
  const [newMpin, setNewMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [forgotNotice, setForgotNotice] = useState('');

  const changePhone = (value: string) => {
    const nextPhone = value.replace(/\D/g, '').slice(0, 10);
    if (nextPhone !== phone) {
      setOtpSent(false);
      setOtp(''); setNewMpin(''); setConfirmMpin('');
    }
    setPhone(nextPhone);
  };

  const submitLogin = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setForgotNotice('');
    if (!phonePattern.test(phone)) { setError('Enter a valid 10-digit mobile number.'); return; }
    if (!pinPattern.test(mpin)) { setError('Enter all six mPIN digits.'); return; }
    setLoading(true);
    try {
      await loginMpin(phone, mpin);
      nav(next, { replace: true });
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Unable to sign in right now.');
    } finally {
      setLoading(false);
    }
  };

  const sendResetOtp = async () => {
    setError('');
    setNotice('');
    if (!phonePattern.test(phone)) { setError('Enter a valid 10-digit mobile number first.'); return; }
    setLoading(true);
    try {
      await requestPhoneOtp(phone, 'RESET_MPIN');
      setOtpSent(true);
      setNotice('Demo OTP generated. Check the API server terminal. SMS delivery is not configured; codes expire in five minutes.');
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Unable to request an OTP right now.');
    } finally {
      setLoading(false);
    }
  };

  const submitReset = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    if (!phonePattern.test(phone)) { setError('Enter a valid 10-digit mobile number.'); return; }
    if (!pinPattern.test(otp)) { setError('Enter the six-digit OTP from the API server terminal.'); return; }
    if (!pinPattern.test(newMpin)) { setError('Choose a new mPIN with exactly six digits.'); return; }
    if (newMpin !== confirmMpin) { setError('The new mPIN entries do not match.'); return; }
    setLoading(true);
    try {
      await resetMpin({ phone, otp, mpin: newMpin });
      setMode('LOGIN');
      setMpin('');
      setOtp('');
      setNewMpin('');
      setConfirmMpin('');
      setOtpSent(false);
      setNotice('Your mPIN was reset. Sign in with your new six-digit code.');
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'Unable to reset the mPIN right now.');
    } finally {
      setLoading(false);
    }
  };

  const useDifferentUser = () => {
    setDifferentUser(true);
    setPhone('');
    setMpin('');
    setOtpSent(false);
    setOtp(''); setNewMpin(''); setConfirmMpin('');
    setError('');
    setNotice('');
    setForgotNotice('');
  };
  const useRememberedUser = () => {
    if (!rememberedAccount) return;
    setDifferentUser(false);
    setPhone(rememberedAccount.phone);
    setMpin('');
    setOtpSent(false);
    setOtp(''); setNewMpin(''); setConfirmMpin('');
    setMode('LOGIN');
    setError('');
    setNotice('');
  };

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[linear-gradient(180deg,#ddf8fb_0%,#e8f9ff_38%,#ffffff_100%)]">
      <main className="mx-auto flex min-h-dvh w-full max-w-[620px] flex-col px-5 pb-8 pt-7 sm:px-9 sm:pt-9">
        <header className="flex justify-center"><AuthBrand /></header>

        <section className="mt-12 flex-1 sm:mt-[clamp(3rem,10vh,6rem)]" aria-label="Phone and mPIN sign in">
          <div className="text-center">
            <h1 className="text-[27px] font-extrabold tracking-tight text-[#354052] sm:text-[30px]">
              {mode === 'LOGIN' ? 'Login using mPIN' : 'Reset your mPIN'}
            </h1>
            {mode === 'LOGIN' ? (
              <p className="mt-7 text-lg font-light tracking-wide text-slate-600 sm:text-xl">
                {rememberedAccount && !differentUser ? `Welcome ${rememberedAccount.name}!` : 'Sign in with your mobile number'}
              </p>
            ) : (
              <p className="mt-5 text-sm leading-relaxed text-slate-600">Verify your mobile number with a demo OTP, then choose a new six-digit mPIN.</p>
            )}
          </div>

          {mode === 'LOGIN' ? (
            <form onSubmit={submitLogin} className="mt-8 space-y-6" noValidate>
              {differentUser && (
                <label className="mx-auto block max-w-[520px] text-left text-sm font-semibold text-slate-700">
                  Mobile number
                  <input
                    aria-label="Mobile number"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={10}
                    value={phone}
                    onChange={(event) => changePhone(event.target.value)}
                    placeholder="10-digit mobile number"
                    className="mt-2 h-12 w-full rounded-2xl border border-[#b7dfe8] bg-white px-4 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
                  />
                </label>
              )}
              <div>
                <label htmlFor="login-mpin" className="mb-5 block text-center text-lg font-light tracking-wide text-slate-600 sm:text-xl">Enter mPIN below</label>
                <PinSlots id="login-mpin" label="Six-digit mPIN" value={mpin} onChange={setMpin} disabled={loading} />
              </div>
              <div className="flex items-center justify-between gap-4 text-[15px] font-extrabold text-[#172b59] sm:text-base">
                <button type="button" className="rounded-lg py-2 text-left hover:text-brand-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200" onClick={() => setForgotNotice('Password recovery is not configured for this demo. Use Reset mPIN to verify your phone and choose a new sign-in code.')}>
                  Forgot Password?
                </button>
                <button type="button" className="rounded-lg py-2 text-right hover:text-brand-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200" onClick={() => { setMode('RESET'); setError(''); setNotice(''); setForgotNotice(''); setOtpSent(false); }}>
                  Reset mPIN?
                </button>
              </div>
              {forgotNotice && <Alert tone="info">{forgotNotice}</Alert>}
              {error && <Alert tone="error">{error}</Alert>}
              {notice && <Alert tone="success">{notice}</Alert>}
              <Button type="submit" block size="lg" loading={loading} disabled={!pinPattern.test(mpin) || (differentUser && !phonePattern.test(phone))}>
                Sign in securely
              </Button>
            </form>
          ) : (
            <form onSubmit={submitReset} className="mt-7 space-y-5" noValidate>
              <label className="block text-sm font-semibold text-slate-700">
                Mobile number
                <input aria-label="Mobile number" type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={phone} onChange={(event) => changePhone(event.target.value)} placeholder="10-digit mobile number" className="mt-2 h-12 w-full rounded-2xl border border-[#b7dfe8] bg-white px-4 text-base text-slate-900 outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-100" />
              </label>
              <Button type="button" variant="secondary" block onClick={() => void sendResetOtp()} loading={loading} disabled={!phonePattern.test(phone)}>
                {otpSent ? 'Resend demo OTP' : 'Send demo OTP'}
              </Button>
              {otpSent && <>
                <label className="block text-sm font-semibold text-slate-700">
                  Six-digit OTP
                  <input aria-label="Six-digit OTP" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="Enter the code from the server terminal" className="mt-2 h-12 w-full rounded-2xl border border-[#b7dfe8] bg-white px-4 text-center text-lg tracking-[0.35em] text-slate-900 outline-none placeholder:tracking-normal placeholder:text-sm placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-100" />
                </label>
                <div>
                  <label htmlFor="reset-mpin" className="mb-3 block text-sm font-semibold text-slate-700">New six-digit mPIN</label>
                  <PinSlots id="reset-mpin" label="New six-digit mPIN" value={newMpin} onChange={setNewMpin} disabled={loading} />
                </div>
                <label className="block text-sm font-semibold text-slate-700">
                  Confirm new mPIN
                  <input aria-label="Confirm new mPIN" type="password" inputMode="numeric" autoComplete="new-password" maxLength={6} value={confirmMpin} onChange={(event) => setConfirmMpin(event.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="Repeat the six digits" className="mt-2 h-12 w-full rounded-2xl border border-[#b7dfe8] bg-white px-4 text-center text-lg tracking-[0.35em] text-slate-900 outline-none placeholder:tracking-normal placeholder:text-sm placeholder:text-slate-400 focus:border-sky-400 focus:ring-4 focus:ring-sky-100" />
                </label>
              </>}
              {error && <Alert tone="error">{error}</Alert>}
              {notice && <Alert tone="success">{notice}</Alert>}
              <Button type="submit" block size="lg" loading={loading} disabled={!otpSent || !pinPattern.test(otp) || !pinPattern.test(newMpin) || newMpin !== confirmMpin}>
                Save new mPIN
              </Button>
              <button type="button" onClick={() => { setMode('LOGIN'); setError(''); setOtp(''); setNewMpin(''); setConfirmMpin(''); setOtpSent(false); }} className="min-h-11 w-full rounded-xl text-sm font-bold text-brand-700 hover:bg-white/60">Back to mPIN login</button>
            </form>
          )}

          <section className="mt-14 sm:mt-20" aria-label="Biometric option">
            <div className="flex items-center gap-3 text-center text-base font-medium text-slate-500 sm:text-lg">
              <span className="h-px flex-1 border-t border-dashed border-slate-400" />
              <span>Enable biometric?</span>
              <span className="h-px flex-1 border-t border-dashed border-slate-400" />
            </div>
            <div className="mt-7 flex items-center justify-between px-2 sm:px-3">
              <div className="flex items-center gap-5 text-slate-900" aria-hidden="true">
                <ScanFace className="size-10 stroke-[1.7]" />
                <Fingerprint className="size-11 stroke-[1.7]" />
              </div>
              <button type="button" role="switch" aria-checked="false" aria-label="Enable biometric login on this device" disabled className="relative inline-flex h-9 w-[72px] cursor-not-allowed items-center rounded-full bg-slate-300 opacity-80">
                <span className="ml-1 inline-block size-7 rounded-full bg-white shadow-sm" />
              </button>
            </div>
            <p className="mt-6 px-2 text-sm leading-relaxed text-slate-600 sm:text-base">
              Biometric unlock is available in the mobile app through your device&apos;s secure keychain. Web biometric verification is not configured, so this option stays off here.
            </p>
          </section>

          <div className="mt-12 space-y-4 text-center sm:mt-14">
            {rememberedAccount && (
              <button type="button" onClick={differentUser ? useRememberedUser : useDifferentUser} className="min-h-12 rounded-xl px-5 text-lg font-extrabold text-[#172b59] hover:bg-white/60 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-sky-200">
                {differentUser ? `Back to ${rememberedAccount.name}` : 'Different User?'}
              </button>
            )}
            <p className="text-sm text-slate-600">
              New to RailOne? <Link to={`/register${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-extrabold text-brand-700 hover:underline">Register with phone</Link>
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-semibold text-slate-500">
              <Link to={`/guest${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="rounded-lg py-2 hover:text-brand-700">Guest preview · read only</Link>
              <Link to={`/legacy-sign-in${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="rounded-lg py-2 hover:text-brand-700">Email / admin sign-in</Link>
            </div>
            <p className="mx-auto flex max-w-md items-start justify-center gap-2 text-[11px] leading-relaxed text-slate-500">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-slate-400" aria-hidden />
              Your mPIN is checked by the server; only your name and phone are remembered in this browser. Payments and wallet actions still require an online server response.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
