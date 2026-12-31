import React, { useEffect, useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api, messageOf } from '../api';
import { useAuth } from '../AuthContext';
import { useOfflineSync } from '../OfflineSyncContext';
import type { RootStackParamList, TrainType, User } from '../types';
import { AppButton, COLORS, Field, formatDate, Money, Muted, Notice, Page, Panel, SectionTitle, styles } from '../ui';

export function ProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, refresh, logout, updateUser } = useAuth();
  const { submit } = useOfflineSync();
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { setName(user?.name ?? ''); setPhone(user?.phone ?? ''); }, [user]);
  if (!user) return <Page topSafeArea={false}><Muted>Account not available.</Muted></Page>;

  const saveProfile = async () => {
    if (name.trim().length < 2) { setError('Enter a name with at least two characters.'); return; }
    if (phone.trim() && !/^[6-9]\d{9}$/.test(phone.trim())) { setError('Enter a valid 10-digit Indian mobile number or leave it blank.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const nextName = name.trim();
      const nextPhone = phone.trim() || null;
      const result = await submit<{ user: User }>('PROFILE_PATCH', { name: nextName, phone: nextPhone });
      if (result.state === 'PENDING' && user) updateUser({ ...user, name: nextName, phone: nextPhone });
      else await refresh();
      setMessage(result.state === 'PENDING' ? 'Profile saved on this device · Pending sync. The server remains authoritative.' : 'Profile details saved.');
    } catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  };

  const savePreference = async (key: string, value: unknown) => {
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await submit<{ user: User }>('PROFILE_PATCH', { preferences: { [key]: value } });
      if (result.state === 'PENDING' && user) updateUser({ ...user, preferences: { ...user.preferences, [key]: value } });
      else await refresh();
      setMessage(result.state === 'PENDING' ? 'Setting saved on this device · Pending sync.' : 'Setting updated.');
    } catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  };

  const changePassword = async () => {
    if (!currentPassword) { setError('Enter the current password.'); return; }
    if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) { setError('New password must be at least 8 characters and contain a letter and a number.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      await api('/me/password', { method: 'POST', body: { currentPassword, newPassword } });
      setCurrentPassword(''); setNewPassword(''); setMessage('Password updated. Other active sessions were signed out.');
    } catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  };

  const prefs = user.preferences ?? {};
  return <Page topSafeArea={false} refreshing={busy}>
    <Text style={{ color: COLORS.ink, fontSize: 23, fontWeight: '900' }}>Profile & settings</Text>
    <Panel>
      <Text style={{ color: COLORS.brandDark, fontSize: 18, fontWeight: '900' }}>{user.name}</Text>
      <Muted>{user.email ?? 'Phone sign-in account'} · {user.role === 'ADMIN' ? 'Administrator' : 'Prototype account'}</Muted>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}><Muted>Test wallet balance</Muted><Money paise={user.walletBalancePaise} /></View>
      <AppButton title="Open test wallet" secondary onPress={() => navigation.navigate('Wallet')} />
      <Muted>Member since {formatDate(user.createdAt)}</Muted>
    </Panel>

    <Panel>
      <SectionTitle>Personal details</SectionTitle>
      <Field label="Full name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={80} />
      <Field label="Email" value={user.email ?? ''} editable={false} />
      <Field label="Mobile number" value={phone} onChangeText={(value) => setPhone(value.replace(/\D/g, '').slice(0, 10))} keyboardType="phone-pad" maxLength={10} editable={!user.mpinEnabled} placeholder="10-digit Indian number" />
      {user.mpinEnabled ? <Muted>Phone is the verified mPIN sign-in identifier. Use a verified phone-change flow to update it.</Muted> : null}
      <AppButton title="Save profile" onPress={() => void saveProfile()} loading={busy} />
    </Panel>

    <Panel>
      <SectionTitle>App preferences</SectionTitle>
      <Preference label="Booking notifications" description="Confirmation and cancellation alerts" value={prefs.notifyBookings ?? true} onChange={(value) => void savePreference('notifyBookings', value)} />
      <Preference label="Offers and tips" description="Occasional prototype feature tips" value={prefs.notifyOffers ?? false} onChange={(value) => void savePreference('notifyOffers', value)} />
      <Preference label="Paperless ticket display" description="Show ticket information in app" value={prefs.paperlessTicket ?? true} onChange={(value) => void savePreference('paperlessTicket', value)} />
      <Text style={styles.label}>Language</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {([['en', 'English'], ['hi', 'हिन्दी']] as const).map(([value, label]) => <Option key={value} active={(prefs.language ?? 'en') === value} label={label} onPress={() => void savePreference('language', value)} />)}
      </View>
      <Text style={styles.label}>Default train category</Text>
      <View style={{ flexDirection: 'row', gap: 7 }}>
        {(['ORDINARY', 'EXPRESS', 'SUPERFAST'] as const).map((value: TrainType) => <Option key={value} active={(prefs.defaultTrainType ?? 'EXPRESS') === value} label={value === 'EXPRESS' ? 'Mail / Exp.' : value[0] + value.slice(1).toLowerCase()} onPress={() => void savePreference('defaultTrainType', value)} />)}
      </View>
      <Muted>Language selection is saved as a preference; the prototype interface currently remains in English.</Muted>
    </Panel>

    <Panel>
      {user.passwordEnabled ? <>
        <SectionTitle>Change password</SectionTitle>
        <Field label="Current password" value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry autoComplete="current-password" />
        <Field label="New password" value={newPassword} onChangeText={setNewPassword} secureTextEntry autoComplete="new-password" placeholder="8+ characters, one letter and one number" />
        <AppButton title="Update password" secondary onPress={() => void changePassword()} loading={busy} />
      </> : <>
        <SectionTitle>mPIN sign-in</SectionTitle>
        <Muted>To reset this phone account’s mPIN, sign out and choose Reset mPIN? on the entry screen.</Muted>
      </>}
    </Panel>

    <Panel>
      <SectionTitle>API server</SectionTitle>
      <Muted>Current API address can be changed from Configure API server on the sign-in screen. Sign out first; use HTTPS for non-local servers.</Muted>
    </Panel>

    <Notice tone="warning">RailwayOne Pro is an independent prototype, not affiliated with Indian Railways, CRIS, IRCTC or RailOne. All schedules, fares, wallet credits, tickets and payment flows are simulated.</Notice>
    {error ? <Notice tone="error">{error}</Notice> : null}
    {message ? <Notice tone={message.includes('Pending sync') ? 'warning' : 'success'}>{message}</Notice> : null}
    <AppButton title="Sign out" danger onPress={() => { void logout(); }} />
  </Page>;
}

function Preference({ label, description, value, onChange }: { label: string; description: string; value: boolean; onChange: (value: boolean) => void }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderTopWidth: 1, borderColor: COLORS.line, paddingVertical: 10 }}>
    <View style={{ flex: 1 }}><Text style={{ color: COLORS.ink, fontWeight: '800', fontSize: 13 }}>{label}</Text><Muted>{description}</Muted></View>
    <Switch value={value} onValueChange={onChange} trackColor={{ false: '#CBD5E1', true: '#93C5FD' }} thumbColor={value ? COLORS.brand : '#F8FAFC'} />
  </View>;
}

function Option({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  return <Pressable onPress={onPress} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 42, padding: 7, borderRadius: 10, borderWidth: 1, borderColor: active ? COLORS.brand : COLORS.line, backgroundColor: active ? '#EFF6FF' : 'white' }}><Text style={{ color: active ? COLORS.brandDark : COLORS.ink, fontSize: 11, fontWeight: '800', textAlign: 'center' }}>{label}</Text></Pressable>;
}
