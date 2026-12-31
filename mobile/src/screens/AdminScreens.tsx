import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { api, messageOf } from '../api';
import type { Booking, BookingStatus, PageMeta, PaymentMethod, Station, Transaction } from '../types';
import { AppButton, COLORS, Counter, Field, formatDateTime, Loading, Money, Muted, Notice, Page, Panel, SectionTitle, styles } from '../ui';

interface AdminPageResponse<T> { meta: PageMeta; [key: string]: T | PageMeta }
type AdminUser = {
  id: string; name: string; email: string | null; phone: string | null; role: 'USER' | 'ADMIN'; disabled: boolean;
  walletBalancePaise: number; bookings: number; lastLoginAt: string | null; createdAt: string;
};
type AdminBooking = Booking & { user: { email: string | null; name: string } };
type AdminTransaction = Transaction & { user: { email: string | null }; booking: { bookingRef: string } | null };
type AdminStation = Station & { id: number; lat: number; lng: number; isActive: boolean };
type ErrorRow = { id: string; level: string; source: string; message: string; stack: string | null; path: string | null; method: string | null; status: number | null; requestId: string | null; userId: string | null; createdAt: string };
type AuditRow = { id: string; action: string; entity: string; entityId: string | null; actorId: string | null; ip: string | null; meta: Record<string, unknown> | null; createdAt: string };

function useAdminData<T>(path: string, refreshMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      try { const response = await api<T>(path); if (alive) { setData(response); setError(''); } }
      catch (reason) { if (alive) setError(messageOf(reason)); }
      finally { if (alive) setLoading(false); }
    };
    void load();
    const interval = refreshMs > 0 ? setInterval(() => void load(), refreshMs) : undefined;
    return () => { alive = false; if (interval) clearInterval(interval); };
  }, [path, refreshMs, version]);
  return { data, error, loading, reload };
}

function AdminTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return <View style={{ gap: 4, marginBottom: 3 }}>
    <Text style={{ color: COLORS.ink, fontSize: 23, fontWeight: '900' }}>{title}</Text><Muted>{subtitle}</Muted>
  </View>;
}

function Pager({ meta, onPage }: { meta?: PageMeta; onPage: (page: number) => void }) {
  if (!meta || meta.totalPages <= 1) return null;
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 }}>
    <AppButton title="Previous" compact secondary disabled={meta.page <= 1} onPress={() => onPage(meta.page - 1)} />
    <Muted>Page {meta.page} of {meta.totalPages} · {meta.total} records</Muted>
    <AppButton title="Next" compact secondary disabled={meta.page >= meta.totalPages} onPress={() => onPage(meta.page + 1)} />
  </View>;
}

function SelectChips<T extends string>({ value, options, onChange }: { value: T; options: Array<{ value: T; label: string }>; onChange: (value: T) => void }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
    {options.map((option) => <Pressable key={option.value} onPress={() => onChange(option.value)} style={{ paddingHorizontal: 11, paddingVertical: 8, borderRadius: 17, backgroundColor: value === option.value ? COLORS.brand : 'white' }}><Text style={{ color: value === option.value ? 'white' : COLORS.ink, fontSize: 11, fontWeight: '800' }}>{option.label}</Text></Pressable>)}
  </ScrollView>;
}

function Metric({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return <Panel style={{ flex: 1, minWidth: '46%' }}><Muted>{label}</Muted><Text style={{ color: COLORS.ink, fontSize: 21, fontWeight: '900' }}>{value}</Text>{hint ? <Muted>{hint}</Muted> : null}</Panel>;
}

interface Stats {
  users: { total: number; admins: number; newLast7Days: number; activeSessions: number };
  bookings: { total: number; byStatus: Record<string, number>; byType: Record<string, number> };
  revenue: { grossPaise: number; refundsPaise: number };
  transactions: Array<{ type: string; status: string; count: number; amountPaise: number }>;
  errorsLast24h: number;
  daily: Array<{ d: string; bookings: number; confirmed: number; revenue: number }>;
  topRoutes: Array<{ src: string; dst: string | null; n: number }>;
}

export function AdminOverviewScreen() {
  const { data, error, loading, reload } = useAdminData<Stats>('/admin/stats', 30_000);
  return <Page topSafeArea={false}>
    <AdminTitle title="Admin overview" subtitle="Prototype database statistics · refreshes every 30 seconds" />
    <Notice tone="warning">Administrator tools operate on simulated prototype data only. They do not control real railway services.</Notice>
    {error ? <Notice tone="error">{error}</Notice> : null}
    {loading && !data ? <Loading /> : null}
    {data ? <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
        <Metric label="Users" value={data.users.total} hint={`${data.users.newLast7Days} new in 7 days · ${data.users.activeSessions} sessions`} />
        <Metric label="Bookings" value={data.bookings.total} hint={`${data.bookings.byType.UNRESERVED ?? 0} journey · ${data.bookings.byType.PLATFORM ?? 0} platform`} />
        <Metric label="Gross test payments" value={<Money paise={data.revenue.grossPaise} />} hint={`Test refunds: ₹${(data.revenue.refundsPaise / 100).toFixed(2)}`} />
        <Metric label="Errors (24h)" value={data.errorsLast24h} hint={`${data.users.admins} admin accounts`} />
      </View>
      <Panel>
        <SectionTitle>Bookings by status</SectionTitle>
        {Object.entries(data.bookings.byStatus).map(([status, count]) => <View key={status} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }}><Text style={{ color: COLORS.ink, fontWeight: '700' }}>{status.replace(/_/g, ' ')}</Text><Text style={{ color: COLORS.brandDark, fontWeight: '900' }}>{count}</Text></View>)}
        {!Object.keys(data.bookings.byStatus).length ? <Muted>No bookings yet.</Muted> : null}
      </Panel>
      <Panel>
        <SectionTitle>Last 14 days</SectionTitle>
        {data.daily.slice(-7).map((day) => <View key={day.d} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}><Muted style={{ width: 88 }}>{day.d}</Muted><View style={{ flex: 1, height: 9, backgroundColor: '#E2E8F0', borderRadius: 6, overflow: 'hidden' }}><View style={{ width: `${Math.min(100, day.bookings * 10)}%`, height: '100%', backgroundColor: COLORS.brand }} /></View><Text style={{ width: 45, textAlign: 'right', color: COLORS.ink, fontWeight: '800' }}>{day.bookings} · {day.confirmed}</Text></View>)}
        <Muted>Counts: bookings · confirmed/test-paid. This chart is not a measure of real transactions.</Muted>
      </Panel>
      <Panel>
        <SectionTitle>Most-used sample routes</SectionTitle>
        {data.topRoutes.map((route, index) => <View key={`${route.src}-${route.dst}-${index}`} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }}><Text style={{ color: COLORS.ink, fontWeight: '700' }}>{route.src}{route.dst ? ` → ${route.dst}` : ' · Platform'}</Text><Muted>{route.n} records</Muted></View>)}
        {!data.topRoutes.length ? <Muted>No route activity yet.</Muted> : null}
      </Panel>
    </> : null}
    <AppButton title="Refresh statistics" secondary onPress={reload} />
  </Page>;
}

export function AdminUsersScreen() {
  const [query, setQuery] = useState('');
  const [applied, setApplied] = useState('');
  const [role, setRole] = useState<'' | 'USER' | 'ADMIN'>('');
  const [disabled, setDisabled] = useState<'' | 'true' | 'false'>('');
  const [page, setPage] = useState(1);
  const path = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: '20' });
    if (applied) params.set('q', applied); if (role) params.set('role', role); if (disabled) params.set('disabled', disabled);
    return `/admin/users?${params.toString()}`;
  }, [page, applied, role, disabled]);
  const { data, error, loading, reload } = useAdminData<{ users: AdminUser[]; meta: PageMeta }>(path);
  const toggle = (user: AdminUser) => Alert.alert(`${user.disabled ? 'Enable' : 'Disable'} this account?`, `${user.name} · ${user.email ?? user.phone ?? 'Phone-only account'}`, [
    { text: 'Cancel', style: 'cancel' },
    { text: user.disabled ? 'Enable' : 'Disable', style: user.disabled ? 'default' : 'destructive', onPress: () => { void api(`/admin/users/${user.id}`, { method: 'PATCH', body: { disabled: !user.disabled } }).then(reload).catch((reason) => Alert.alert('Update failed', messageOf(reason))); } },
  ]);
  return <Page topSafeArea={false}>
    <AdminTitle title="Users" subtitle="Search accounts and manage prototype access" />
    <Notice tone="warning">Disabling an account revokes its prototype sessions. No production user access is affected.</Notice>
    <Panel><Field label="Search name, email or phone" value={query} onChangeText={setQuery} placeholder="Search users" /><AppButton title="Search" compact onPress={() => { setApplied(query.trim()); setPage(1); }} /></Panel>
    <SelectChips value={role} options={[{ value: '', label: 'All roles' }, { value: 'USER', label: 'Users' }, { value: 'ADMIN', label: 'Admins' }]} onChange={(value) => { setRole(value); setPage(1); }} />
    <SelectChips value={disabled} options={[{ value: '', label: 'All accounts' }, { value: 'false', label: 'Enabled' }, { value: 'true', label: 'Disabled' }]} onChange={(value) => { setDisabled(value); setPage(1); }} />
    {error ? <Notice tone="error">{error}</Notice> : null}
    {loading && !data ? <Loading /> : null}
    {data?.users.map((user) => <Panel key={user.id}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><Text style={{ flex: 1, color: COLORS.ink, fontWeight: '900' }}>{user.name}</Text><Text style={{ color: user.disabled ? COLORS.red : COLORS.green, fontSize: 10, fontWeight: '900' }}>{user.disabled ? 'DISABLED' : 'ENABLED'}</Text></View>
      <Muted>{user.email ?? 'Phone-only account'} · {user.role}{user.phone ? ` · ${user.phone}` : ''}</Muted>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Muted>{user.bookings} bookings</Muted><Money paise={user.walletBalancePaise} /></View>
      <Muted>Joined {formatDateTime(user.createdAt)}{user.lastLoginAt ? ` · last login ${formatDateTime(user.lastLoginAt)}` : ''}</Muted>
      <AppButton title={user.disabled ? 'Enable account' : 'Disable account'} secondary compact onPress={() => toggle(user)} />
    </Panel>)}
    {data?.users.length === 0 ? <Panel><Muted>No accounts match these filters.</Muted></Panel> : null}
    <Pager meta={data?.meta} onPage={setPage} />
  </Page>;
}

export function AdminBookingsScreen() {
  const [query, setQuery] = useState(''); const [applied, setApplied] = useState('');
  const [status, setStatus] = useState<'' | BookingStatus>(''); const [type, setType] = useState<'' | Booking['type']>(''); const [page, setPage] = useState(1);
  const path = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: '20' });
    if (applied) params.set('q', applied); if (status) params.set('status', status); if (type) params.set('type', type);
    return `/admin/bookings?${params.toString()}`;
  }, [page, applied, status, type]);
  const { data, error, loading } = useAdminData<{ bookings: AdminBooking[]; meta: PageMeta }>(path);
  return <Page topSafeArea={false}>
    <AdminTitle title="Bookings" subtitle="Browse simulated journey and platform records" />
    <Panel><Field label="Search reference, email or station" value={query} onChangeText={setQuery} placeholder="Booking ref / email / code" /><AppButton title="Search" compact onPress={() => { setApplied(query.trim()); setPage(1); }} /></Panel>
    <SelectChips value={status} options={[{ value: '', label: 'All statuses' }, ...(['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'EXPIRED'] as const).map((value) => ({ value, label: value.replace(/_/g, ' ') }))]} onChange={(value) => { setStatus(value); setPage(1); }} />
    <SelectChips value={type} options={[{ value: '', label: 'All types' }, { value: 'UNRESERVED', label: 'Journey' }, { value: 'PLATFORM', label: 'Platform' }]} onChange={(value) => { setType(value); setPage(1); }} />
    {error ? <Notice tone="error">{error}</Notice> : null}{loading && !data ? <Loading /> : null}
    {data?.bookings.map((booking) => <Panel key={booking.id}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><Text style={{ color: COLORS.brandDark, fontWeight: '900' }}>{booking.bookingRef}</Text><Text style={{ color: COLORS.amber, fontWeight: '900', fontSize: 10 }}>{booking.status.replace(/_/g, ' ')}</Text></View>
      <Text style={{ color: COLORS.ink, fontWeight: '800' }}>{booking.type === 'PLATFORM' ? `${booking.source.code} · Platform entry` : `${booking.source.code} → ${booking.destination?.code}`}</Text>
      <Muted>{booking.user.name} · {booking.user.email ?? 'Phone-only account'}</Muted>
      <Muted>{booking.passengers} passenger{booking.passengers === 1 ? '' : 's'} · {formatDateTime(booking.createdAt)}</Muted>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Muted>{booking.paymentMethod ?? 'Unpaid'}</Muted><Money paise={booking.totalPaise} /></View>
    </Panel>)}
    {data?.bookings.length === 0 ? <Panel><Muted>No booking records match these filters.</Muted></Panel> : null}
    <Pager meta={data?.meta} onPage={setPage} />
  </Page>;
}

export function AdminTransactionsScreen() {
  const [query, setQuery] = useState(''); const [applied, setApplied] = useState('');
  const [type, setType] = useState<'' | Transaction['type']>(''); const [status, setStatus] = useState<'' | Transaction['status']>(''); const [method, setMethod] = useState<'' | PaymentMethod>(''); const [page, setPage] = useState(1);
  const path = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: '20' });
    if (applied) params.set('q', applied); if (type) params.set('type', type); if (status) params.set('status', status); if (method) params.set('method', method);
    return `/admin/transactions?${params.toString()}`;
  }, [page, applied, type, status, method]);
  const { data, error, loading } = useAdminData<{ transactions: AdminTransaction[]; meta: PageMeta }>(path);
  return <Page topSafeArea={false}>
    <AdminTitle title="Transactions" subtitle="Simulated payment, refund and test-wallet activity" />
    <Notice tone="warning">Transaction records describe prototype events only. No real payment was processed.</Notice>
    <Panel><Field label="Search transaction, user or booking" value={query} onChangeText={setQuery} placeholder="Transaction ref / email" /><AppButton title="Search" compact onPress={() => { setApplied(query.trim()); setPage(1); }} /></Panel>
    <SelectChips value={type} options={[{ value: '', label: 'All types' }, { value: 'BOOKING_PAYMENT', label: 'Payments' }, { value: 'REFUND', label: 'Refunds' }, { value: 'WALLET_TOPUP', label: 'Top-ups' }]} onChange={(value) => { setType(value); setPage(1); }} />
    <SelectChips value={status} options={[{ value: '', label: 'All results' }, { value: 'SUCCESS', label: 'Success' }, { value: 'FAILED', label: 'Failed' }]} onChange={(value) => { setStatus(value); setPage(1); }} />
    <SelectChips value={method} options={[{ value: '', label: 'All methods' }, { value: 'WALLET', label: 'Wallet' }, { value: 'DEMO_UPI', label: 'Test UPI' }, { value: 'DEMO_CARD', label: 'Test card' }]} onChange={(value) => { setMethod(value); setPage(1); }} />
    {error ? <Notice tone="error">{error}</Notice> : null}{loading && !data ? <Loading /> : null}
    {data?.transactions.map((transaction) => <Panel key={transaction.id}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><Text style={{ flex: 1, color: COLORS.brandDark, fontWeight: '900' }}>{transaction.txnRef}</Text><Text style={{ color: transaction.status === 'SUCCESS' ? COLORS.green : COLORS.red, fontWeight: '900', fontSize: 10 }}>{transaction.status}</Text></View>
      <Text style={{ color: COLORS.ink, fontWeight: '800' }}>{transaction.type.replace(/_/g, ' ')} · {transaction.method.replace('DEMO_', 'TEST ')}</Text>
      <Muted>{transaction.user.email ?? 'Phone-only account'}{transaction.booking ? ` · ${transaction.booking.bookingRef}` : ''}</Muted>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Muted>{formatDateTime(transaction.createdAt)}</Muted><Money paise={transaction.amountPaise} /></View>
      {transaction.failureReason ? <Muted>{transaction.failureReason}</Muted> : null}
    </Panel>)}
    {data?.transactions.length === 0 ? <Panel><Muted>No transaction records match these filters.</Muted></Panel> : null}
    <Pager meta={data?.meta} onPage={setPage} />
  </Page>;
}

type StationForm = { code: string; name: string; city: string; state: string; zone: string; lat: string; lng: string; isPopular: boolean; isActive: boolean };
const emptyStation: StationForm = { code: '', name: '', city: '', state: '', zone: '', lat: '', lng: '', isPopular: false, isActive: true };

export function AdminStationsScreen() {
  const [query, setQuery] = useState(''); const [applied, setApplied] = useState(''); const [page, setPage] = useState(1);
  const [form, setForm] = useState<StationForm>(emptyStation); const [editing, setEditing] = useState<number | null>(null); const [formOpen, setFormOpen] = useState(false);
  const [message, setMessage] = useState(''); const [errorMessage, setErrorMessage] = useState(''); const [saving, setSaving] = useState(false);
  const path = useMemo(() => { const params = new URLSearchParams({ page: String(page), pageSize: '30' }); if (applied) params.set('q', applied); return `/admin/stations?${params.toString()}`; }, [page, applied]);
  const { data, error, loading, reload } = useAdminData<{ stations: AdminStation[]; zones: string[]; meta: PageMeta }>(path);

  const edit = (station: AdminStation) => {
    setEditing(station.id); setForm({ code: station.code, name: station.name, city: station.city, state: station.state ?? '', zone: station.zone ?? '', lat: String(station.lat), lng: String(station.lng), isPopular: !!station.isPopular, isActive: station.isActive }); setFormOpen(true); setErrorMessage(''); setMessage('');
  };
  const save = async () => {
    const code = form.code.trim().toUpperCase();
    const latitude = Number(form.lat);
    const longitude = Number(form.lng);
    if (editing == null && !/^[A-Z]{1,5}$/.test(code)) { setErrorMessage('Station code must contain 1–5 letters.'); return; }
    if (form.name.trim().length < 2 || form.name.trim().length > 80 || form.city.trim().length < 2 || form.city.trim().length > 60 || form.state.trim().length < 2 || form.state.trim().length > 60) { setErrorMessage('Enter a station name, city and state within the displayed length limits.'); return; }
    if (form.zone.trim().length < 2 || form.zone.trim().length > 6) { setErrorMessage('Railway zone must contain 2–6 characters.'); return; }
    if (!Number.isFinite(latitude) || latitude < 6 || latitude > 37.5 || !Number.isFinite(longitude) || longitude < 68 || longitude > 97.5) { setErrorMessage('Coordinates must be valid and within the supported India station dataset bounds (6–37.5° N, 68–97.5° E).'); return; }
    setSaving(true); setErrorMessage(''); setMessage('');
    const body = { name: form.name.trim(), city: form.city.trim(), state: form.state.trim(), zone: form.zone.trim().toUpperCase(), lat: latitude, lng: longitude, isPopular: form.isPopular, isActive: form.isActive };
    try {
      if (editing == null) await api('/admin/stations', { method: 'POST', body: { ...body, code } });
      else await api(`/admin/stations/${editing}`, { method: 'PATCH', body });
      setMessage(editing == null ? 'Station added.' : 'Station updated.'); setForm(emptyStation); setEditing(null); setFormOpen(false); reload();
    } catch (reason) { setErrorMessage(messageOf(reason)); }
    finally { setSaving(false); }
  };
  const toggle = async (station: AdminStation, field: 'isActive' | 'isPopular') => {
    try { await api(`/admin/stations/${station.id}`, { method: 'PATCH', body: { [field]: !station[field] } }); reload(); }
    catch (reason) { setErrorMessage(messageOf(reason)); }
  };
  return <Page topSafeArea={false}>
    <AdminTitle title="Stations" subtitle="Manage the sample station dataset and station cache" />
    <Notice tone="warning">Changes affect prototype station search and mock route generation only.</Notice>
    <Panel><Field label="Search station code, name or city" value={query} onChangeText={setQuery} placeholder="Station search" /><AppButton title="Search" compact onPress={() => { setApplied(query.trim()); setPage(1); }} /><AppButton title={formOpen ? 'Close station form' : 'Add station'} secondary compact onPress={() => { setEditing(null); setForm(emptyStation); setFormOpen(!formOpen); setMessage(''); setErrorMessage(''); }} /></Panel>
    {formOpen ? <Panel>
      <SectionTitle>{editing == null ? 'New station' : `Edit ${form.code}`}</SectionTitle>
      <Field label="Station code" value={form.code} onChangeText={(value) => setForm({ ...form, code: value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5) })} editable={editing == null} maxLength={5} />
      <Field label="Station name" value={form.name} onChangeText={(value) => setForm({ ...form, name: value })} maxLength={80} />
      <Field label="City" value={form.city} onChangeText={(value) => setForm({ ...form, city: value })} maxLength={60} />
      <Field label="State" value={form.state} onChangeText={(value) => setForm({ ...form, state: value })} maxLength={60} />
      <Field label="Railway zone" value={form.zone} onChangeText={(value) => setForm({ ...form, zone: value.toUpperCase() })} maxLength={6} />
      <View style={{ flexDirection: 'row', gap: 9 }}><Field style={{ flex: 1 }} label="Latitude" value={form.lat} onChangeText={(value) => setForm({ ...form, lat: value.replace(/[^\d.-]/g, '') })} keyboardType="decimal-pad" /><Field style={{ flex: 1 }} label="Longitude" value={form.lng} onChangeText={(value) => setForm({ ...form, lng: value.replace(/[^\d.-]/g, '') })} keyboardType="decimal-pad" /></View>
      <ToggleRow label="Popular station" value={form.isPopular} onChange={(value) => setForm({ ...form, isPopular: value })} />
      <ToggleRow label="Active in station search" value={form.isActive} onChange={(value) => setForm({ ...form, isActive: value })} />
      {errorMessage ? <Notice tone="error">{errorMessage}</Notice> : null}
      <AppButton title="Save station" onPress={() => void save()} loading={saving} />
      <AppButton title="Cancel" secondary onPress={() => { setFormOpen(false); setEditing(null); }} />
    </Panel> : null}
    {message ? <Notice tone="success">{message}</Notice> : null}{error ? <Notice tone="error">{error}</Notice> : null}{loading && !data ? <Loading /> : null}
    {data?.stations.map((station) => <Panel key={station.id}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><Text style={{ color: COLORS.brandDark, fontWeight: '900' }}>{station.code} · {station.name}</Text><Text style={{ color: station.isActive ? COLORS.green : COLORS.red, fontWeight: '900', fontSize: 10 }}>{station.isActive ? 'ACTIVE' : 'INACTIVE'}</Text></View>
      <Muted>{station.city}, {station.state} · {station.zone} · {station.lat.toFixed(4)}, {station.lng.toFixed(4)}</Muted>
      <Muted>{station.isPopular ? 'Popular' : 'Not popular'}</Muted>
      <View style={{ flexDirection: 'row', gap: 8 }}><AppButton title="Edit" compact secondary onPress={() => edit(station)} /><AppButton title={station.isActive ? 'Deactivate' : 'Activate'} compact danger={station.isActive} secondary={!station.isActive} onPress={() => void toggle(station, 'isActive')} /><AppButton title={station.isPopular ? 'Unmark popular' : 'Mark popular'} compact secondary onPress={() => void toggle(station, 'isPopular')} /></View>
    </Panel>)}
    {data?.stations.length === 0 ? <Panel><Muted>No stations match this query.</Muted></Panel> : null}
    <Pager meta={data?.meta} onPage={setPage} />
    {data?.zones?.length ? <Muted>Zones in dataset: {data.zones.join(', ')}</Muted> : null}
  </Page>;
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 42 }}><View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: value ? COLORS.brand : COLORS.line, backgroundColor: value ? COLORS.brand : 'white', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: 'white', fontWeight: '900' }}>{value ? '✓' : ''}</Text></View><Text style={{ color: COLORS.ink, fontWeight: '700' }}>{label}</Text></Pressable>;
}

interface Health {
  status: string; version: string; node: string; environment: string; startedAt: string; uptimeSec: number;
  database: { ok: boolean; latencyMs: number; error?: string };
  migrations: Array<{ name: string; appliedAt: string | null }>;
  memory: { rssMb: number; heapUsedMb: number; systemFreeMb: number };
  loadAvg: number[]; stationCache: { size: number; loadedAt: string | null }; pendingPayments: number;
}

export function AdminHealthScreen() {
  const { data, error, loading, reload } = useAdminData<Health>('/admin/health', 15_000);
  return <Page topSafeArea={false}>
    <AdminTitle title="System health" subtitle="Prototype API and database status · refreshes every 15 seconds" />
    {error ? <Notice tone="error">{error}</Notice> : null}{loading && !data ? <Loading /> : null}
    {data ? <>
      <Panel><SectionTitle>Service</SectionTitle><Text style={{ color: data.status === 'ok' ? COLORS.green : COLORS.red, fontWeight: '900' }}>{data.status.toUpperCase()}</Text><Muted>Version {data.version} · Node {data.node} · {data.environment}</Muted><Muted>Started {formatDateTime(data.startedAt)} · uptime {Math.floor(data.uptimeSec / 3600)}h {Math.floor(data.uptimeSec / 60) % 60}m</Muted></Panel>
      <Panel><SectionTitle>Database</SectionTitle><Text style={{ color: data.database.ok ? COLORS.green : COLORS.red, fontWeight: '900' }}>{data.database.ok ? `Connected · ${data.database.latencyMs} ms` : 'Unavailable'}</Text>{data.database.error ? <Muted>{data.database.error}</Muted> : null}<Muted>{data.pendingPayments} pending test payments</Muted></Panel>
      <Panel><SectionTitle>Resources</SectionTitle><Muted>RSS {data.memory.rssMb} MB · heap {data.memory.heapUsedMb} MB · system free {data.memory.systemFreeMb} MB</Muted><Muted>Load average: {data.loadAvg.join(' · ')}</Muted><Muted>Station cache: {data.stationCache.size} records{data.stationCache.loadedAt ? ` · loaded ${formatDateTime(data.stationCache.loadedAt)}` : ''}</Muted></Panel>
      <Panel><SectionTitle>Database migrations</SectionTitle>{data.migrations.slice(0, 10).map((migration) => <View key={migration.name} style={{ borderTopWidth: 1, borderColor: COLORS.line, paddingVertical: 7 }}><Text style={{ color: COLORS.ink, fontWeight: '700', fontSize: 12 }}>{migration.name}</Text><Muted>{migration.appliedAt ? formatDateTime(migration.appliedAt) : 'Not applied / unfinished'}</Muted></View>)}{!data.migrations.length ? <Muted>No migration records returned.</Muted> : null}</Panel>
    </> : null}
    <AppButton title="Refresh health" secondary onPress={reload} />
  </Page>;
}

export function AdminLogsScreen() {
  const [tab, setTab] = useState<'errors' | 'audit'>('errors');
  const [query, setQuery] = useState(''); const [applied, setApplied] = useState(''); const [page, setPage] = useState(1);
  const [level, setLevel] = useState<'' | 'error' | 'warn'>(''); const [source, setSource] = useState<'' | 'server' | 'web'>(''); const [action, setAction] = useState('');
  const path = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: '20' }); if (applied) params.set('q', applied);
    if (tab === 'errors') { if (level) params.set('level', level); if (source) params.set('source', source); return `/admin/errors?${params.toString()}`; }
    if (action) params.set('action', action); return `/admin/audit?${params.toString()}`;
  }, [tab, page, applied, level, source, action]);
  const { data, error, loading } = useAdminData<{ errors: ErrorRow[]; entries: AuditRow[]; actions: string[]; meta: PageMeta }>(path);
  return <Page topSafeArea={false}>
    <AdminTitle title="Error & audit logs" subtitle="Prototype client/server errors and administrator actions" />
    <SelectChips value={tab} options={[{ value: 'errors', label: 'Errors' }, { value: 'audit', label: 'Audit trail' }]} onChange={(value) => { setTab(value); setPage(1); }} />
    <Panel><Field label={tab === 'errors' ? 'Search message, path or request ID' : 'Search action, entity or ID'} value={query} onChangeText={setQuery} placeholder="Search log records" /><AppButton title="Search" compact onPress={() => { setApplied(query.trim()); setPage(1); }} /></Panel>
    {tab === 'errors' ? <>
      <SelectChips value={level} options={[{ value: '', label: 'All levels' }, { value: 'error', label: 'Errors' }, { value: 'warn', label: 'Warnings' }]} onChange={(value) => { setLevel(value); setPage(1); }} />
      <SelectChips value={source} options={[{ value: '', label: 'All sources' }, { value: 'server', label: 'Server' }, { value: 'web', label: 'Web client' }]} onChange={(value) => { setSource(value); setPage(1); }} />
    </> : null}
    {error ? <Notice tone="error">{error}</Notice> : null}{loading && !data ? <Loading /> : null}
    {tab === 'errors' ? data?.errors?.map((row) => <Pressable key={row.id} onPress={() => Alert.alert(row.message, `${formatDateTime(row.createdAt)} · ${row.source} · ${row.method} ${row.path} · ${row.status}${row.requestId ? `\nRequest ID: ${row.requestId}` : ''}${row.stack ? `\n\n${row.stack.slice(0, 2500)}` : ''}`)} style={{ backgroundColor: 'white', borderWidth: 1, borderColor: COLORS.line, padding: 13, borderRadius: 13, gap: 5 }}><Text style={{ color: COLORS.ink, fontWeight: '800' }}>{row.message}</Text><Muted>{row.level.toUpperCase()} · {row.source} · {formatDateTime(row.createdAt)}</Muted><Muted>{row.method} {row.path} · HTTP {row.status}{row.requestId ? ` · ${row.requestId}` : ''}</Muted></Pressable>) : null}
    {tab === 'audit' ? data?.entries?.map((row) => <Pressable key={row.id} onPress={() => Alert.alert(row.action, `${row.entity}${row.entityId ? ` · ${row.entityId}` : ''}\nActor: ${row.actorId ?? 'system'}\nIP: ${row.ip ?? '—'}\n${row.meta ? JSON.stringify(row.meta, null, 2) : 'No additional details'}`)} style={{ backgroundColor: 'white', borderWidth: 1, borderColor: COLORS.line, padding: 13, borderRadius: 13, gap: 5 }}><Text style={{ color: COLORS.brandDark, fontWeight: '900' }}>{row.action}</Text><Muted>{row.entity}{row.entityId ? ` · ${row.entityId}` : ''}</Muted><Muted>{formatDateTime(row.createdAt)} · {row.actorId ? row.actorId.slice(0, 12) : 'system'}</Muted></Pressable>) : null}
    {!loading && tab === 'errors' && data?.errors?.length === 0 ? <Panel><Muted>No error logs found.</Muted></Panel> : null}
    {!loading && tab === 'audit' && data?.entries?.length === 0 ? <Panel><Muted>No audit entries found.</Muted></Panel> : null}
    <Pager meta={data?.meta} onPage={setPage} />
  </Page>;
}
