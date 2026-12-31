import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronRight, Download, HelpCircle, History, LayoutDashboard, Lock, LogOut, Smartphone, Ticket, UserRound, Wallet,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { fmtDate, initials, inr } from '@/lib/format';
import { passwordIssues } from '@/lib/validation';
import type { User } from '@/lib/types';
import { useAuth, ME_KEY } from '@/hooks/useAuth';
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { useToast } from '@/hooks/useToast';
import { useInstallPrompt } from '@/hooks/useInstallPrompt';
import { PageHeader } from '@/components/PageHeader';
import { Card, SectionTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SelectField, TextField, Toggle } from '@/components/ui/Field';
import { Alert } from '@/components/ui/feedback';
import { Badge } from '@/components/ui/Badge';

const PROFILE_ACTIONS = [
  { to: '#personal', label: 'My account', icon: UserRound, tone: 'bg-sky-100 text-sky-700' },
  { to: '/wallet?topup=1', label: 'Demo wallet', icon: Wallet, tone: 'bg-emerald-100 text-emerald-700' },
  { to: '#password', label: 'Change password', icon: Lock, tone: 'bg-violet-100 text-violet-700' },
  { to: '/tickets', label: 'My bookings', icon: Ticket, tone: 'bg-cyan-100 text-cyan-700' },
  { to: '/history', label: 'Transactions', icon: History, tone: 'bg-amber-100 text-amber-700' },
  { to: '/help', label: 'Help & support', icon: HelpCircle, tone: 'bg-rose-100 text-rose-600' },
];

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

  return (
    <div className="space-y-5">
      <PageHeader title="You" subtitle="Your account and app settings" back={false} />

      <section className="rounded-[26px] bg-gradient-to-br from-sky-50 via-white to-blue-50 p-4 shadow-sm ring-1 ring-sky-100 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="flex size-[58px] shrink-0 items-center justify-center rounded-full bg-brand-600 text-xl font-extrabold text-white shadow-sm">{initials(user.name)}</span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">RailwayOne Pro · Demo account</p>
            <p className="mt-0.5 truncate text-lg font-extrabold text-[#182c5d]">{user.name}</p>
            <p className="truncate text-xs text-slate-500">{user.email ?? 'Phone sign-in account'}</p>
          </div>
          <Link to="#personal" className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-brand-200 bg-white px-3 text-[11px] font-bold text-brand-700 shadow-sm">Edit <ChevronRight className="size-3.5" /></Link>
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-white/90 px-3 py-3 ring-1 ring-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><Wallet className="size-5" /></span>
            <span><span className="block text-[11px] font-medium text-slate-500">Demo wallet balance</span><span className="block text-lg font-extrabold leading-tight text-slate-800">{wallet.isPending ? '—' : inr(wallet.data?.balancePaise ?? 0)}</span></span>
          </div>
          <div className="flex items-center gap-1.5">
            <Link to="/wallet" className="inline-flex h-9 items-center rounded-full px-2.5 text-[11px] font-semibold text-brand-700 hover:bg-brand-50">Transactions</Link>
            <Link to="/wallet?topup=1" className="inline-flex h-9 items-center rounded-full bg-brand-600 px-3 text-[11px] font-bold text-white shadow-sm hover:bg-brand-700">Add</Link>
          </div>
        </div>
      </section>

      <Card className="p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[14px] font-bold text-[#182c5d]">Profile completion</h2>
            <p className="mt-0.5 text-xs text-slate-500">Add a mobile number to complete your demo profile.</p>
          </div>
          <span className="text-sm font-extrabold tabular-nums text-slate-700">{profileCompletion}%</span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${profileCompletion}%` }} /></div>
        <Link to="#personal" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-700">View account details <ChevronRight className="size-3.5" /></Link>
      </Card>

      <section aria-labelledby="profile-shortcuts">
        <SectionTitle id="profile-shortcuts">Account & services</SectionTitle>
        <div className="grid grid-cols-3 gap-2.5">
          {PROFILE_ACTIONS.map(({ to, label, icon: Icon, tone }) => (
            <Link key={label} to={to} className="group flex min-h-[96px] flex-col items-center justify-center gap-2 rounded-2xl bg-white px-2 py-3 text-center shadow-card ring-1 ring-slate-200/60 transition hover:-translate-y-0.5 hover:ring-brand-200">
              <span className={`flex size-11 items-center justify-center rounded-2xl ${tone}`}><Icon className="size-[22px]" /></span>
              <span className="text-[11px] font-semibold leading-tight text-slate-700">{label}</span>
            </Link>
          ))}
        </div>
      </section>

      {user.role === 'ADMIN' && (
        <Link to="/admin" className="flex items-center gap-3 rounded-2xl bg-brand-900 p-4 text-white shadow-raised">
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
