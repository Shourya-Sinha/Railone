import React, { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StatusBar, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ArrowLeft, CreditCard, Eye, Fingerprint, IdCard, KeyRound, Pencil, ReceiptText, RefreshCw, Ticket, Users, Wallet,
} from 'lucide-react-native';
import { api, messageOf } from '../api';
import { useAuth } from '../AuthContext';
import { useOfflineSync } from '../OfflineSyncContext';
import { clearBiometricMpin, getDeviceBiometry, hasBiometricMpin } from '../biometricAuth';
import type { RootStackParamList, TrainType, User } from '../types';
import { AppButton, COLORS, Field, formatDate, Muted, Notice, SectionTitle, styles } from '../ui';

const PROFILE_TILES = [
  { action: 'password', label: 'Change\nPassword', Icon: KeyRound, backgroundColor: '#DFF5FB', color: '#4DB3D0' },
  { action: 'account', label: 'My\nAccount', Icon: CreditCard, backgroundColor: '#E8F8E8', color: '#7CC98B' },
  { action: 'biometric', label: 'Biometric', Icon: Fingerprint, backgroundColor: '#FFF1F7', color: '#8C8490' },
  { action: 'transfer', label: 'Transfer\nTicket', Icon: Ticket, backgroundColor: '#EEF8FC', color: '#65B5C9' },
  { action: 'transactions', label: 'My Transac\ntions', Icon: ReceiptText, backgroundColor: '#FFF1DF', color: '#E3A34D' },
  { action: 'aadhaar', label: 'Link Your\nAadhaar', Icon: IdCard, backgroundColor: '#F0F0ED', color: '#B8B576' },
] as const;

export function ProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, refresh, logout, updateUser } = useAuth();
  const { submit } = useOfflineSync();
  const scrollRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const personalOffset = useRef(0);
  const passwordOffset = useRef(0);
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [biometryType, setBiometryType] = useState<string | null>(null);
  const [biometricStored, setBiometricStored] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);

  useEffect(() => { setName(user?.name ?? ''); setPhone(user?.phone ?? ''); }, [user]);
  useEffect(() => {
    let alive = true;
    void Promise.all([getDeviceBiometry(), hasBiometricMpin()]).then(([type, stored]) => {
      if (!alive) return;
      setBiometryType(type);
      setBiometricStored(stored);
      setBiometricEnabled(Boolean(type && stored));
    });
    return () => { alive = false; };
  }, []);

  if (!user) return <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' }}><Muted>Account not available.</Muted></SafeAreaView>;

  const scrollTo = (offset: React.MutableRefObject<number>) => scrollRef.current?.scrollTo({ y: Math.max(0, offset.current - 12), animated: true });

  const saveProfile = async () => {
    if (name.trim().length < 2) { setError('Enter a name with at least two characters.'); return; }
    if (phone.trim() && !/^[6-9]\d{9}$/.test(phone.trim())) { setError('Enter a valid 10-digit Indian mobile number or leave it blank.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const nextName = name.trim();
      const nextPhone = phone.trim() || null;
      const result = await submit<{ user: User }>('PROFILE_PATCH', { name: nextName, phone: nextPhone });
      if (result.state === 'PENDING') updateUser({ ...user, name: nextName, phone: nextPhone });
      else await refresh();
      setEditingProfile(false);
      setMessage(result.state === 'PENDING' ? 'Profile saved on this device · Pending sync. The server remains authoritative.' : 'Profile details saved.');
    } catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  };

  const savePreference = async (key: string, value: unknown) => {
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await submit<{ user: User }>('PROFILE_PATCH', { preferences: { [key]: value } });
      if (result.state === 'PENDING') updateUser({ ...user, preferences: { ...user.preferences, [key]: value } });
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

  const toggleBiometric = async (enabled: boolean) => {
    if (!enabled) {
      await clearBiometricMpin();
      setBiometricStored(false);
      setBiometricEnabled(false);
      setMessage('Saved biometric mPIN removed from this device.');
      return;
    }
    if (!biometryType) {
      Alert.alert('Biometric unavailable', 'This device did not report available biometrics. No biometric check is simulated.');
      return;
    }
    if (!biometricStored) {
      Alert.alert('Enable at sign-in', 'Sign out and sign in with your mPIN to enable secure biometric unlock on this device.');
      return;
    }
    setBiometricEnabled(true);
  };

  const handleTile = (action: (typeof PROFILE_TILES)[number]['action']) => {
    if (action === 'account') { setEditingProfile(false); scrollTo(personalOffset); return; }
    if (action === 'password') { scrollTo(passwordOffset); return; }
    if (action === 'transactions') { navigation.navigate('History'); return; }
    if (action === 'transfer') { Alert.alert('Transfer ticket', 'Ticket transfer is not available in this prototype.'); return; }
    if (action === 'aadhaar') { Alert.alert('Aadhaar linking', 'Aadhaar linking is not available here. Do not enter real Aadhaar details.'); }
  };

  const prefs = user.preferences ?? {};
  const profileCompletion = Math.round(([user.name, user.email, user.phone].filter(Boolean).length / 3) * 100);
  const walletLabel = `₹ ${(user.walletBalancePaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <View style={{ flex: 1, backgroundColor: 'white' }}>
      <StatusBar barStyle="dark-content" />
      <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: '#E0F8FD' }}>
        <ScrollView ref={scrollRef} style={{ backgroundColor: 'white' }} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 18 }}>
          <View style={{ backgroundColor: '#E0F8FD', borderBottomLeftRadius: 30, borderBottomRightRadius: 30, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back to Home" onPress={() => navigation.navigate('MainTabs', { screen: 'Home' })} style={{ width: 44, height: 44, borderRadius: 24, borderWidth: 2, borderColor: '#86D2E4', alignItems: 'center', justifyContent: 'center' }}>
              <ArrowLeft size={21} color="#1267B7" />
            </Pressable>
            <View style={{ alignItems: 'center', marginTop: 20 }}>
              <View accessibilityElementsHidden style={{ width: 110, height: 110, borderRadius: 56, backgroundColor: '#43AED8', alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 23, height: 23, borderRadius: 12, backgroundColor: '#D8C5EF' }} />
                <View style={{ width: 43, height: 19, borderRadius: 24, backgroundColor: '#D8C5EF', marginTop: 8 }} />
              </View>
              <Text numberOfLines={1} style={{ maxWidth: '100%', color: '#17191E', fontSize: 20, fontWeight: '900', letterSpacing: 0.6, marginTop: 14 }}>{user.name.toLocaleUpperCase()}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 13, marginTop: 2 }}>
                <Pressable accessibilityRole="button" onPress={() => { setEditingProfile(false); scrollTo(personalOffset); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 5 }}>
                  <Eye size={16} color="#2872B5" /><Text style={{ color: '#2872B5', fontSize: 14, fontWeight: '700' }}>View Details</Text>
                </Pressable>
                <Text style={{ color: '#60666A' }}>|</Text>
                <Pressable accessibilityRole="button" onPress={() => { setEditingProfile(true); scrollTo(personalOffset); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 5 }}>
                  <Pencil size={16} color="#2872B5" /><Text style={{ color: '#2872B5', fontSize: 14, fontWeight: '700' }}>Edit Details</Text>
                </Pressable>
              </View>
            </View>

            <View style={{ minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 25, borderRadius: 40, backgroundColor: 'white', paddingHorizontal: 14, paddingVertical: 10 }}>
              <View style={{ width: 44, height: 44, borderRadius: 24, backgroundColor: '#E8F8EE', alignItems: 'center', justifyContent: 'center' }}><Wallet size={27} color="#2AB86F" fill="#61D78D" /></View>
              <View style={{ flex: 1, minWidth: 0 }}><Text style={{ color: '#666B70', fontSize: 13 }}>R-Wallet</Text><Text style={{ color: '#087B59', fontSize: 21, fontWeight: '900' }}>{walletLabel}</Text></View>
              <Pressable accessibilityRole="button" accessibilityLabel="Refresh wallet balance" onPress={() => void refresh()} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 20 }}><RefreshCw size={23} color="#1171B8" /></Pressable>
              <Pressable accessibilityRole="button" onPress={() => navigation.navigate('WalletTopup')} style={{ height: 42, minWidth: 76, paddingHorizontal: 18, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0867F5' }}><Text style={{ color: 'white', fontSize: 14, fontWeight: '700' }}>Add</Text></Pressable>
            </View>
          </View>

          <View style={{ marginHorizontal: 18, marginTop: 14, borderWidth: 1, borderColor: '#D7EFF5', borderRadius: 14, paddingHorizontal: 13, paddingVertical: 13, backgroundColor: 'white' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: '#393C42', fontSize: 14 }}>Profile Complete</Text><Text style={{ color: '#30343A', fontSize: 15 }}>{profileCompletion}%</Text>
            </View>
            <View style={{ height: 6, backgroundColor: '#E4E9E9', borderRadius: 4, marginTop: 9, overflow: 'hidden' }}><View style={{ width: `${profileCompletion}%`, height: '100%', borderRadius: 4, backgroundColor: '#418B4B' }} /></View>
          </View>

          <Pressable accessibilityRole="button" onPress={() => Alert.alert('Saved passengers', 'Passenger details are not stored by this prototype.')} style={{ minHeight: 86, flexDirection: 'row', alignItems: 'center', gap: 11, marginHorizontal: 18, marginTop: 14, borderRadius: 17, backgroundColor: '#FFF0DD', paddingHorizontal: 13, paddingVertical: 10 }}>
            <View style={{ width: 46, height: 46, borderRadius: 24, backgroundColor: '#FFE2A9', alignItems: 'center', justifyContent: 'center' }}><Users size={27} color="#EDB34D" fill="#F4C66B" /></View>
            <View style={{ flex: 1 }}><Text style={{ color: '#17191E', fontSize: 13, fontWeight: '800' }}>Saved Passengers</Text><Text style={{ color: '#58595A', fontSize: 11, marginTop: 2 }}>Add/Edit Passenger info</Text></View>
            <RefreshCw size={18} color="#D7AE50" />
            <View style={{ height: 50, minWidth: 72, alignItems: 'center', justifyContent: 'center', borderRadius: 28, backgroundColor: '#F6C55F', paddingHorizontal: 14 }}><Text style={{ color: '#885D20', fontSize: 14 }}>Add</Text></View>
          </Pressable>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, marginHorizontal: 18, marginTop: 16 }}>
            {PROFILE_TILES.map(({ action, label, Icon, backgroundColor, color }) => {
              const biometric = action === 'biometric';
              return <Pressable key={action} accessibilityRole={biometric ? undefined : 'button'} accessibilityLabel={label.replace('\n', ' ')} onPress={biometric ? undefined : () => handleTile(action)} style={{ width: '31.5%', minHeight: 102, alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 15, backgroundColor, paddingHorizontal: 5, paddingVertical: 9 }}>
                <Icon size={28} color={color} strokeWidth={2.2} />
                {biometric ? <View style={{ flexDirection: 'row', alignItems: 'center', height: 27, marginVertical: -3 }}><Switch accessibilityLabel="Biometric sign-in" value={biometricEnabled} onValueChange={(value) => void toggleBiometric(value)} disabled={!biometryType && !biometricStored} trackColor={{ false: '#D1D2D4', true: '#60B77B' }} thumbColor="white" style={{ transform: [{ scaleX: 0.75 }, { scaleY: 0.75 }] }} /><Text style={{ color: '#696D71', fontSize: 10, marginLeft: -6 }}>{biometricEnabled ? 'On' : 'Off'}</Text></View> : null}
                <Text style={{ color: '#273342', fontSize: 11, lineHeight: 15, textAlign: 'center', fontWeight: '500' }}>{label}</Text>
              </Pressable>;
            })}
          </View>

          <View onLayout={(event) => { personalOffset.current = event.nativeEvent.layout.y; }} style={{ marginTop: 20, marginHorizontal: 16, borderWidth: 1, borderColor: COLORS.line, borderRadius: 18, backgroundColor: 'white', padding: 15, gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <SectionTitle>Personal details</SectionTitle>
              <Pressable accessibilityRole="button" onPress={() => setEditingProfile((value) => !value)}><Text style={{ color: COLORS.brand, fontSize: 12, fontWeight: '800' }}>{editingProfile ? 'Cancel edit' : 'Edit'}</Text></Pressable>
            </View>
            <Muted>{user.email ?? 'Phone sign-in account'} · {user.role === 'ADMIN' ? 'Administrator' : 'Prototype account'}</Muted>
            {!editingProfile ? <>
              <View style={{ borderTopWidth: 1, borderColor: COLORS.line, paddingTop: 8 }}><Text style={styles.label}>Full name</Text><Text style={{ color: COLORS.ink, fontWeight: '700', marginTop: 3 }}>{user.name}</Text></View>
              <View style={{ borderTopWidth: 1, borderColor: COLORS.line, paddingTop: 8 }}><Text style={styles.label}>Email</Text><Text style={{ color: COLORS.ink, fontWeight: '700', marginTop: 3 }}>{user.email ?? 'Not provided'}</Text></View>
              <View style={{ borderTopWidth: 1, borderColor: COLORS.line, paddingTop: 8 }}><Text style={styles.label}>Mobile number</Text><Text style={{ color: COLORS.ink, fontWeight: '700', marginTop: 3 }}>{user.phone ?? 'Not provided'}</Text></View>
              <Muted>Member since {formatDate(user.createdAt)}</Muted>
            </> : <>
              <Field label="Full name" value={name} onChangeText={setName} autoCapitalize="words" maxLength={80} />
              <Field label="Email" value={user.email ?? ''} editable={false} />
              <Field label="Mobile number" value={phone} onChangeText={(value) => setPhone(value.replace(/\D/g, '').slice(0, 10))} keyboardType="phone-pad" maxLength={10} editable={!user.mpinEnabled} placeholder="10-digit Indian number" />
              {user.mpinEnabled ? <Muted>Phone is the verified mPIN sign-in identifier. Use a verified phone-change flow to update it.</Muted> : null}
              <AppButton title="Save profile" onPress={() => void saveProfile()} loading={busy} />
            </>}
          </View>

          <View style={{ marginHorizontal: 16, marginTop: 13, borderWidth: 1, borderColor: COLORS.line, borderRadius: 18, backgroundColor: 'white', padding: 15, gap: 10 }}>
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
          </View>

          <View onLayout={(event) => { passwordOffset.current = event.nativeEvent.layout.y; }} style={{ marginHorizontal: 16, marginTop: 13, borderWidth: 1, borderColor: COLORS.line, borderRadius: 18, backgroundColor: 'white', padding: 15, gap: 10 }}>
            {user.passwordEnabled ? <>
              <SectionTitle>Change password</SectionTitle>
              <Field label="Current password" value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry autoComplete="current-password" />
              <Field label="New password" value={newPassword} onChangeText={setNewPassword} secureTextEntry autoComplete="new-password" placeholder="8+ characters, one letter and one number" />
              <AppButton title="Update password" secondary onPress={() => void changePassword()} loading={busy} />
            </> : <>
              <SectionTitle>mPIN sign-in</SectionTitle>
              <Muted>To reset this phone account’s mPIN, sign out and choose Reset mPIN? on the entry screen.</Muted>
            </>}
          </View>

          <View style={{ marginHorizontal: 16, marginTop: 13, borderWidth: 1, borderColor: COLORS.line, borderRadius: 18, backgroundColor: 'white', padding: 15, gap: 8 }}>
            <SectionTitle>API server</SectionTitle>
            <Muted>Current API address can be changed from Configure API server on the sign-in screen. Sign out first; use HTTPS for non-local servers.</Muted>
          </View>
          <Notice tone="warning">RailwayOne Pro is an independent prototype, not affiliated with Indian Railways, CRIS, IRCTC or RailOne. All schedules, fares, wallet credits, tickets and payment flows are simulated.</Notice>
          {error ? <Notice tone="error">{error}</Notice> : null}
          {message ? <Notice tone={message.includes('Pending sync') ? 'warning' : 'success'}>{message}</Notice> : null}
          <View style={{ marginHorizontal: 16, marginTop: 4, marginBottom: 18 }}><AppButton title="Sign out" danger onPress={() => { void logout(); }} /></View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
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
