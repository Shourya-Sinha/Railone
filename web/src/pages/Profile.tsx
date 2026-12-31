import { useEffect, useState, type ComponentType, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, ChevronRight, CreditCard, Download, Eye, Fingerprint, IdCard, KeyRound, LayoutDashboard,
  LogOut, Pencil, ReceiptText, RefreshCw, Smartphone, Ticket, Users, Wallet,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { fmtDate, inr } from '@/lib/format';
import { passwordIssues } from '@/lib/validation';
import type { User } from '@/lib/types';
import { useAuth, ME_KEY } from '@/hooks/useAuth';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { useToast } from '@/hooks/useToast';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';
import { Card, SectionTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SelectField, TextField, Toggle } from '@/components/ui/Field';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/Badge';

const FEATURE_TILES: { label: string; icon: ComponentType<{ className?: string }>; tint: string; action: 'password' | 'account' | 'biometric' | 'transfer' | 'transactions' | 'aadhaar' }[] = [
  { label: 'Change Password', icon: KeyRound, tint: 'bg-[#dff5fb] text-[#4db3d0]', action: 'password' },
  { label: 'My Account', icon: CreditCard, tint: 'bg-[#e8f8e8] text-[#7cc98b]', action: 'account' },
  { label: 'Biometric', icon: Fingerprint, tint: 'bg-[#fff1f7] text-[#8c8490]', action: 'biometric' },
  { label: 'Transfer Ticket', icon: Ticket, tint: 'bg-[#eef8fc] text-[#65b5c9]', action: 'transfer' },
  { label: 'My Transactions', icon: ReceiptText, tint: 'bg-[#fff1df] text-[#e3a34d]', action: 'transactions' },
  { label: 'Link Your Aadhaar', icon: IdCard, tint: 'bg-[#f0f0ed] text-[#b8b576]', action: 'aadhaar' },
];

function ProfileTile({ label, Icon, tint, onPress, children }: {
  label: string;
  Icon: ComponentType<{ className?: string }>;
  tint: string;
  onPress?: () => void;
  children?: ReactNode;
}) {
  const content = <>
    <span className={`flex size-[46px] items-center justify-center rounded-[14px] ${tint}`}><Icon className="size-[27px]" /></span>
    {children}
    <span className="text-[12px] font-medium leading-[1.2] text-[#273342]">{label}</span>
  </>;
  const className = 'flex min-h-[112px] flex-col items-center justify-center gap-2 rounded-[18px] px-2 py-3 text-center shadow-[0_1px_5px_rgba(15,50,70,0.04)] transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500';
  return onPress
    ? <button type="button" onClick={onPress} className={`${className} w-full bg-white`}>{content}</button>
    : <div className={`${className} bg-white`}>{content}</div>;
}

export default function ProfilePage() {
  const { user, logout, updateUser } = useAuth();
  const { submit } = useOfflineSync();
  const qc = useQueryClient();
  const toast = useToast();
  const nav = useNavigate();
  const install = useInstallPrompt();
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pw, setPw] = useState({ current: '', next: '' });
  const [pwErrors, setPwErrors] = useState<Record<string, string>>({});
  const prefs = user?.preferences ?? {};

  useEffect(() => { setName(user?.name ?? ''); setPhone(user?.phone ?? ''); }, [user]);

  const wallet = useQuery({ queryKey: ['wallet', 'summary'], queryFn: () => api<{ balancePaise: number }>('/wallet?pageSize=1') });
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => submit<{ user: User }>('PROFILE_PATCH', body),
    onSuccess: (result, body) => {
      if (result.state === 'SYNCED') {
        qc.invalidateQueries({ queryKey: ME_KEY });
        return;
      }
      if (!user) return;
      const preferences = body.preferences as Partial<User['preferences']> | undefined;
      updateUser({
        ...user,
        ...(typeof body.name === 'string' ? { name: body.name } : {}),
        ...(Object.prototype.hasOwnProperty.call(body, 'phone') ? { phone: body.phone as string | null } : {}),
        ...(preferences ? { preferences: { ...user.preferences, ...preferences } } : {}),
      });
    },
  });
  const changePw = useMutation({
    mutationFn: () => api('/me/password', { body: { currentPassword: pw.current, newPassword: pw.next } }),
    onSuccess: () => { setPw({ current: '', next: '' }); toast('Password updated · other sessions signed out'); },
    onError: (e) => e instanceof ApiError && setPwErrors(e.fieldErrors),
  });

  const submitProfile = (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (name.trim().length < 2) errs.name = 'Enter your full name';
    if (phone && !/^[6-9]\d{9}$/.test(phone)) errs.phone = 'Enter a valid 10-digit mobile number';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    save.mutate({ name: name.trim(), phone: phone || null }, {
      onSuccess: (result) => toast(result.state === 'SYNCED' ? 'Profile saved' : 'Profile saved on this device · pending sync'),
      onError: (er) => er instanceof ApiError && setErrors(er.fieldErrors),
    });
  };
  const setPref = (k: string, v: unknown) => save.mutate({ preferences: { [k]: v } }, {
    onSuccess: (result) => toast(result.state === 'SYNCED' ? 'Setting updated' : 'Setting saved on this device · pending sync'),
  });

  const submitPw = (e: FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!pw.current) errs.currentPassword = 'Enter your current password';
    const issues = passwordIssues(pw.next);
    if (issues.length) errs.newPassword = `Needs: ${issues.join(', ').toLowerCase()}`;
    setPwErrors(errs);
    if (!Object.keys(errs).length) changePw.mutate();
  };

  if (!user) return null;
  const profileCompletion = Math.round(([user.name, user.email, user.phone].filter(Boolean).length / 3) * 100);
  const walletBalance = wallet.data?.balancePaise ?? user.walletBalancePaise;
  const jumpTo = (id: string) => document.getElementById(id)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });

  const onTilePress = (action: (typeof FEATURE_TILES)[number]['action']) => {
    if (action === 'password') { jumpTo('password'); return; }
    if (action === 'account') { jumpTo('personal'); return; }
    if (action === 'transactions') { nav('/history'); return; }
    if (action === 'transfer') { toast('Ticket transfer is not available in this prototype.'); return; }
    if (action === 'aadhaar') { toast('Aadhaar linking is not available here. Do not enter real Aadhaar details.'); return; }
    toast('Web biometric verification is not configured. Use the mobile app for device-secured biometric sign-in.');
  };

  return (
    <div className="-mx-4 space-y-4 pb-4 md:mx-0 md:space-y-5">
      <section className="rounded-b-[30px] bg-[#e0f8fd] px-4 pb-6 pt-3 md:rounded-[28px] md:px-6 md:pt-5">
        <div className="mx-auto max-w-[680px]">
          <button type="button" onClick={() => nav('/')} aria-label="Back to Home" className="flex size-[44px] items-center justify-center rounded-full border-2 border-[#86d2e4] text-[#1267b7] transition hover:bg-white/60">
            <ArrowLeft className="size-5" />
          </button>
          <div className="mt-5 flex flex-col items-center text-center">
            <span aria-hidden className="flex size-[112px] flex-col items-center justify-center rounded-full bg-[#43aed8] shadow-sm"><span className="size-[23px] rounded-full bg-[#d8c5ef]" /><span className="mt-2 h-[19px] w-[43px] rounded-[50%] bg-[#d8c5ef]" /></span>
            <h1 className="mt-4 max-w-full truncate text-[21px] font-extrabold tracking-[0.035em] text-[#17191e]">{user.name.toLocaleUpperCase()}</h1>
            <div className="mt-1 flex items-center justify-center gap-3 text-[15px] font-semibold text-[#2872b5]">
              <button type="button" onClick={() => jumpTo('personal')} className="inline-flex items-center gap-1.5 rounded-md px-1 py-1 hover:bg-white/50"><Eye className="size-4" /> View Details</button>
              <span aria-hidden className="text-[#60666a]">|</span>
              <button type="button" onClick={() => jumpTo('personal')} className="inline-flex items-center gap-1.5 rounded-md px-1 py-1 hover:bg-white/50"><Pencil className="size-4" /> Edit Details</button>
            </div>
          </div>

          <div className="mx-auto mt-7 flex min-h-[78px] max-w-[560px] items-center gap-3 rounded-full bg-white px-4 py-3 shadow-sm">
            <span className="flex size-[44px] shrink-0 items-center justify-center rounded-full bg-[#e8f8ee] text-[#29b86f]"><Wallet className="size-[27px]" fill="#61d78d" /></span>
            <span className="min-w-0 flex-1 text-left"><span className="block text-[14px] leading-5 text-[#666b70]">R-Wallet</span><span className="block text-[22px] font-extrabold leading-tight text-[#087b59]">{inr(walletBalance, { decimals: true })}</span></span>
            <button type="button" aria-label="Refresh wallet balance" onClick={() => void wallet.refetch()} className="flex size-10 shrink-0 items-center justify-center rounded-full text-[#1171b8] hover:bg-sky-50"><RefreshCw className={`size-6 ${wallet.isFetching ? 'animate-spin' : ''}`} /></button>
            <Link to="/wallet?topup=1" className="inline-flex h-[42px] shrink-0 items-center justify-center rounded-full bg-[#0867f5] px-5 text-[14px] font-semibold text-white transition hover:bg-blue-700">Add</Link>
          </div>
        </div>
      </section>

      <Card className="mx-3 border border-[#d7eff5] p-4 shadow-none sm:mx-4 md:mx-0">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-medium text-[#393c42]">Profile Complete</h2>
          <span className="text-[16px] font-medium tabular-nums text-[#30343a]">{profileCompletion}%</span>
        </div>
        <div className="mt-2 h-[6px] overflow-hidden rounded-full bg-[#e4e9e9]"><div className="h-full rounded-full bg-[#418b4b] transition-all" style={{ width: `${profileCompletion}%` }} /></div>
      </Card>

      <button type="button" onClick={() => toast('Saved passenger details are not stored by this prototype.')} className="mx-3 flex min-h-[92px] w-[calc(100%-24px)] items-center gap-3 rounded-[18px] bg-[#fff0dd] px-4 py-3 text-left transition hover:bg-[#ffecd3] sm:mx-4 sm:w-[calc(100%-32px)] md:mx-0 md:w-full">
        <span className="flex size-[48px] shrink-0 items-center justify-center rounded-full bg-[#ffe2a9] text-[#edb34d]"><Users className="size-7" fill="#f4c66b" /></span>
        <span className="min-w-0 flex-1"><span className="block text-[14px] font-bold text-[#17191e]">Saved Passengers</span><span className="mt-0.5 block text-[12px] text-[#58595a]">Add/Edit Passenger info</span></span>
        <RefreshCw className="size-5 shrink-0 text-[#d7ae50]" />
        <span className="flex h-[54px] min-w-[78px] items-center justify-center rounded-full bg-[#f6c55f] px-4 text-[14px] font-medium text-[#885d20]">Add</span>
      </button>

      <section aria-label="Profile shortcuts" className="px-3 sm:px-4 md:px-0">
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          {FEATURE_TILES.map(({ label, icon: Icon, tint, action }) => (
            <ProfileTile key={action} label={label} Icon={Icon} tint={tint} onPress={action === 'biometric' ? undefined : () => onTilePress(action)}>
              {action === 'biometric' ? <button type="button" role="switch" aria-checked="false" aria-label="Biometric login unavailable on web" disabled className="flex h-6 w-[72px] cursor-not-allowed items-center justify-between rounded-full border border-[#d2d2d2] bg-white px-1.5 text-[10px] text-[#696d71]"><span className="size-[17px] rounded-full bg-[#bfc2c7]" />Off</button> : null}
            </ProfileTile>
          ))}
        </div>
      </section>

      {user.role === 'ADMIN' && (
        <Link to="/admin" className="mx-3 flex items-center gap-3 rounded-2xl bg-brand-900 p-4 text-white shadow-raised sm:mx-4 md:mx-0">
          <LayoutDashboard className="size-6 text-saffron-400" />
          <span className="flex-1"><span className="block font-bold">Admin dashboard</span><span className="block text-xs text-brand-200">Users, bookings, stations, health & logs</span></span>
          <ChevronRight className="size-5" />
        </Link>
      )}

      <Card id="personal" className="scroll-mt-20 p-4 md:p-5">
        <SectionTitle>Personal details</SectionTitle>
        <div className="mb-4 flex items-center gap-2"><Badge tone={user.role === 'ADMIN' ? 'saffron' : 'blue'}>{user.role === 'ADMIN' ? 'Administrator' : 'Demo traveller'}</Badge><span className="text-xs text-slate-400">Member since {fmtDate(user.createdAt)}</span></div>
        <form onSubmit={submitProfile} noValidate className="space-y-4">
          <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} autoComplete="name" />
          <TextField label="Email" value={user.email ?? ''} disabled hint={user.email ? 'Email cannot be changed in this demo' : 'No email is attached to this phone-only account'} />
          <TextField label="Mobile number" optional inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} error={errors.phone} disabled={user.mpinEnabled} hint={user.mpinEnabled ? 'This verified phone is used for mPIN sign-in and cannot be changed here.' : undefined} />
          <Button type="submit" loading={save.isPending && !!save.variables && 'name' in (save.variables as object)}>Save changes</Button>
        </form>
      </Card>

      <Card id="settings" className="scroll-mt-20 p-4 md:p-5">
        <SectionTitle>App settings</SectionTitle>
        <div className="divide-y divide-slate-100">
          <Toggle label="Booking notifications" description="Confirmation & cancellation alerts" checked={prefs.notifyBookings ?? true} onChange={(v) => setPref('notifyBookings', v)} />
          <Toggle label="Offers & tips" description="Occasional demo feature tips" checked={prefs.notifyOffers ?? false} onChange={(v) => setPref('notifyOffers', v)} />
          <Toggle label="Paperless ticket" description="Show tickets in-app (demo)" checked={prefs.paperlessTicket ?? true} onChange={(v) => setPref('paperlessTicket', v)} />
          <div className="grid gap-4 py-3 sm:grid-cols-2">
            <SelectField label="Language" value={prefs.language ?? 'en'} onChange={(e) => setPref('language', e.target.value)} hint="Interface translation is a placeholder in this demo">
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </SelectField>
            <SelectField label="Default train type" value={prefs.defaultTrainType ?? 'EXPRESS'} onChange={(e) => setPref('defaultTrainType', e.target.value)}>
              <option value="ORDINARY">Ordinary</option>
              <option value="EXPRESS">Mail/Express</option>
              <option value="SUPERFAST">Superfast</option>
            </SelectField>
          </div>
        </div>
      </Card>

      <Card id="password" className="scroll-mt-20 p-4 md:p-5">
        {user.passwordEnabled ? <>
          <SectionTitle>Change password</SectionTitle>
          <form onSubmit={submitPw} noValidate className="space-y-4">
            <TextField label="Current password" type="password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} error={pwErrors.currentPassword} />
            <TextField label="New password" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} error={pwErrors.newPassword} hint="8+ characters with a letter and a number" />
            {changePw.isError && !Object.keys(pwErrors).length && <Alert tone="error">{(changePw.error as Error).message}</Alert>}
            <Button type="submit" variant="secondary" loading={changePw.isPending}>Update password</Button>
          </form>
        </> : <>
          <SectionTitle>mPIN sign-in</SectionTitle>
          <p className="text-sm leading-relaxed text-slate-600">This account signs in with a phone number and six-digit mPIN. To reset the mPIN, sign out and use <strong>Reset mPIN?</strong> on the entry screen.</p>
        </>}
      </Card>

      <Card id="install" className="scroll-mt-20 p-4 md:p-5">
        <SectionTitle>Install app</SectionTitle>
        <div className="flex items-start gap-3">
          <Smartphone className="mt-0.5 size-6 shrink-0 text-brand-700" />
          <div className="flex-1 text-sm text-slate-600">
            {install.installed ? 'RailwayOne Pro is installed on this device.' : install.canInstall ? 'Install RailwayOne Pro on your home screen for a full-screen, app-like experience.' : 'On Android Chrome, open the browser menu and choose “Install app” or “Add to Home screen”.'}
          </div>
        </div>
        {install.canInstall && <Button className="mt-3" icon={<Download className="size-4" />} onClick={() => void install.install()}>Install app</Button>}
      </Card>

      <Card className="p-4 text-xs leading-relaxed text-slate-500 md:p-5">
        <p className="font-semibold text-slate-700">About RailwayOne Pro</p>
        <p className="mt-1">Version 1.0.0 · An original railway booking prototype built for demonstration. It is not affiliated with, endorsed by, or connected to Indian Railways, CRIS, IRCTC or RailOne. All stations, trains, fares and tickets are sample or simulated data.</p>
      </Card>

      <Button variant="outline" block size="lg" icon={<LogOut className="size-5" />} className="!text-red-700" onClick={async () => { await logout(); nav('/welcome'); }}>Sign out</Button>
    </div>
  );
}
