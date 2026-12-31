import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowRight, Fingerprint, MapPin, ScanFace, ShieldCheck } from 'lucide-react-native';
import type { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../AuthContext';
import { ApiError, api, messageOf } from '../api';
import { getDeviceBiometry, hasBiometricMpin, saveBiometricMpin, unlockBiometricMpin, clearBiometricMpin } from '../biometricAuth';
import { readCachedStations, writeCachedStations } from '../offlineQueue';
import { getApiBaseUrl, saveApiBaseUrl } from '../config';
import type { RootStackParamList, Station } from '../types';
import { AppButton, COLORS, Field, Muted, Notice, Page, Panel } from '../ui';

type LoginProps = NativeStackScreenProps<RootStackParamList, 'Login'>;
type SignInProps = NativeStackScreenProps<RootStackParamList, 'SignIn'>;
type RegisterProps = NativeStackScreenProps<RootStackParamList, 'Register'>;
type GuestProps = NativeStackScreenProps<RootStackParamList, 'GuestPreview'>;
type EntryRoute = 'Login' | 'SignIn';
const PHONE_RE = /^[6-9]\d{9}$/;
const PIN_RE = /^\d{6}$/;

function BrandIntro({ showPrototype = true }: { showPrototype?: boolean } = {}) {
  return (
    <View style={{ alignItems: 'center', gap: 4, marginTop: 8, marginBottom: 6 }}>
      <Text accessibilityLabel="RailOne" style={{ color: '#202A34', fontSize: 36, letterSpacing: -1.8, fontWeight: '300' }}>
        Rail<Text style={{ fontWeight: '900' }}>One</Text>
      </Text>
      {showPrototype ? <Text style={{ color: COLORS.muted, fontSize: 9, fontWeight: '800', letterSpacing: 2.2 }}>DEMO PROTOTYPE</Text> : null}
    </View>
  );
}

function PinSlots({ value, onChange, label, disabled = false }: { value: string; onChange: (value: string) => void; label: string; disabled?: boolean }) {
  return (
    <View style={{ position: 'relative', width: '100%', maxWidth: 520, alignSelf: 'center' }}>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={(text) => onChange(text.replace(/\D/g, '').slice(0, 6))}
        secureTextEntry
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="off"
        maxLength={6}
        editable={!disabled}
        caretHidden
        selectionColor="transparent"
        style={{ position: 'absolute', zIndex: 2, left: 0, right: 0, top: 0, bottom: 0, color: 'transparent', opacity: 0.02, fontSize: 1 }}
      />
      <View pointerEvents="none" style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        {Array.from({ length: 6 }, (_, index) => (
          <View key={index} style={{ width: '15.5%', aspectRatio: 0.92, minHeight: 50, maxHeight: 72, alignItems: 'center', justifyContent: 'center', borderWidth: 1.7, borderColor: value[index] ? '#71C4D5' : '#B7DFE8', borderRadius: 15, backgroundColor: '#FFFFFF' }}>
            <Text style={{ color: COLORS.brandDark, fontSize: 24, fontWeight: '800' }}>{value[index] ? '•' : ''}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function biometricName(type: string | null) {
  if (!type) return '';
  if (/face/i.test(type)) return 'Face ID / face unlock';
  if (/finger/i.test(type)) return 'fingerprint';
  if (/iris/i.test(type)) return 'iris';
  return 'device biometrics';
}

function MpinEntryScreen<RouteName extends EntryRoute>({ navigation }: { navigation: NativeStackNavigationProp<RootStackParamList, RouteName> }) {
  const { login, loginMpin, requestPhoneOtp, resetMpin, rememberedAccount } = useAuth();
  // Keep the returning-user screen mPIN-only. Phone entry is an explicit account-selection step.
  const [differentUser, setDifferentUser] = useState(false);
  const [phone, setPhone] = useState(rememberedAccount?.phone ?? '');
  const [mpin, setMpin] = useState('');
  const [mode, setMode] = useState<'MPIN' | 'RESET' | 'PASSWORD'>('MPIN');
  const [otp, setOtp] = useState('');
  const [newMpin, setNewMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [forgotNotice, setForgotNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [serverOpen, setServerOpen] = useState(false);
  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());
  const [serverMessage, setServerMessage] = useState('');
  const [serverError, setServerError] = useState('');
  const [biometryType, setBiometryType] = useState<string | null>(null);
  const [biometricStored, setBiometricStored] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const hasSelectedAccount = differentUser ? PHONE_RE.test(phone) : Boolean(rememberedAccount);

  useEffect(() => {
    let alive = true;
    void Promise.all([getDeviceBiometry(), hasBiometricMpin()]).then(([type, stored]) => {
      if (!alive) return;
      setBiometryType(type);
      setBiometricStored(stored);
      setBiometricEnabled(Boolean(type && stored && rememberedAccount));
    });
    return () => { alive = false; };
  }, [rememberedAccount?.phone]);

  const handlePhone = (value: string) => {
    const nextPhone = value.replace(/\D/g, '').slice(0, 10);
    if (nextPhone !== phone) {
      setMpin(''); setOtpSent(false); setOtp(''); setNewMpin(''); setConfirmMpin(''); setNotice(''); setError('');
    }
    setPhone(nextPhone);
  };
  const setLoginError = (reason: unknown, fallback: string) => setError(reason instanceof ApiError ? reason.message : messageOf(reason) || fallback);

  const submitMpin = async () => {
    setError(''); setNotice(''); setForgotNotice('');
    if (!PHONE_RE.test(phone)) { setError('Enter a valid 10-digit mobile number.'); return; }
    if (!PIN_RE.test(mpin)) { setError('Enter all six mPIN digits.'); return; }
    const previousPhone = rememberedAccount?.phone;
    setBusy(true);
    try {
      await loginMpin(phone, mpin);
      if (biometricEnabled && biometryType) {
        try {
          const saved = await saveBiometricMpin(phone, mpin);
          if (!saved) throw new Error('Secure keychain storage was not available.');
          setBiometricStored(true);
          setNotice('Signed in. Your mPIN is now protected by this device’s biometric prompt.');
        } catch {
          setNotice('Signed in, but biometric storage could not be enabled. Use your mPIN to continue.');
        }
      } else if (biometricStored && (!previousPhone || previousPhone !== phone)) {
        await clearBiometricMpin();
        setBiometricStored(false);
      }
    } catch (reason) {
      setLoginError(reason, 'Unable to sign in right now.');
    } finally {
      setBusy(false);
    }
  };

  const submitBiometric = async () => {
    setError(''); setNotice('');
    if (!biometryType) { setNotice('This device did not report an available biometric method.'); return; }
    setBusy(true);
    try {
      const credentials = await unlockBiometricMpin();
      if (!credentials) { setNotice('No mPIN is saved in the device keychain yet. Sign in once and enable biometrics first.'); return; }
      if (rememberedAccount && credentials.phone !== rememberedAccount.phone) {
        setNotice('The saved biometric mPIN belongs to a different phone. Choose Different User? and sign in manually.');
        return;
      }
      await loginMpin(credentials.phone, credentials.mpin);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) await clearBiometricMpin();
      setLoginError(reason, 'Biometric sign-in was not completed.');
    } finally {
      setBusy(false);
    }
  };

  const toggleBiometric = async (enabled: boolean) => {
    setBiometricEnabled(enabled);
    setNotice('');
    if (!enabled && biometricStored) {
      await clearBiometricMpin();
      setBiometricStored(false);
      setNotice('Saved biometric mPIN removed from this device.');
    } else if (enabled && !biometricStored) {
      setNotice('After you sign in with your mPIN, it will be saved behind the device biometric prompt.');
    }
  };

  const sendOtp = async () => {
    setError(''); setNotice('');
    if (!PHONE_RE.test(phone)) { setError('Enter a valid 10-digit mobile number first.'); return; }
    setBusy(true);
    try {
      await requestPhoneOtp(phone, 'RESET_MPIN');
      setOtpSent(true);
      setNotice('Demo OTP generated. Check the API server terminal. SMS delivery is not configured; the code expires in five minutes.');
    } catch (reason) {
      setLoginError(reason, 'Unable to request an OTP right now.');
    } finally {
      setBusy(false);
    }
  };

  const submitReset = async () => {
    setError(''); setNotice('');
    if (!PHONE_RE.test(phone)) { setError('Enter a valid 10-digit mobile number.'); return; }
    if (!PIN_RE.test(otp)) { setError('Enter the six-digit OTP from the API server terminal.'); return; }
    if (!PIN_RE.test(newMpin)) { setError('Choose a new mPIN with exactly six digits.'); return; }
    if (newMpin !== confirmMpin) { setError('The new mPIN entries do not match.'); return; }
    setBusy(true);
    try {
      await resetMpin({ phone, otp, mpin: newMpin });
      await clearBiometricMpin();
      setBiometricStored(false);
      setBiometricEnabled(false);
      setMode('MPIN');
      setMpin(''); setOtp(''); setNewMpin(''); setConfirmMpin(''); setOtpSent(false);
      setNotice('Your mPIN was reset. Sign in with the new six-digit code.');
    } catch (reason) {
      setLoginError(reason, 'Unable to reset the mPIN right now.');
    } finally {
      setBusy(false);
    }
  };

  const useDifferentUser = () => {
    setMode('MPIN'); setDifferentUser(true); setPhone(''); setMpin(''); setOtpSent(false); setOtp(''); setNewMpin(''); setConfirmMpin(''); setBiometricEnabled(false); setError(''); setNotice(''); setForgotNotice('');
  };
  const useRememberedUser = () => {
    setDifferentUser(false); setPhone(rememberedAccount?.phone ?? ''); setMpin(''); setOtpSent(false); setOtp(''); setNewMpin(''); setConfirmMpin(''); setMode('MPIN'); setBiometricEnabled(Boolean(rememberedAccount && biometryType && biometricStored)); setError(''); setNotice(''); setForgotNotice('');
  };

  const saveServer = async () => {
    setServerMessage(''); setServerError('');
    try {
      const saved = await saveApiBaseUrl(serverUrl);
      setServerUrl(saved);
      setServerMessage('API address saved. Sign in to test the connection.');
    } catch (reason) { setServerError(messageOf(reason)); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#E9F9FC' }}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#E9F9FC' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', gap: 22, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 22 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={{ gap: 14 }}>
            <BrandIntro showPrototype={false} />
            <Text style={{ marginTop: 20, color: '#354052', fontSize: 27, fontWeight: '900', textAlign: 'center' }}>
              {mode === 'RESET' ? 'Reset your mPIN' : mode === 'PASSWORD' ? 'Email sign in' : 'Login using mPIN'}
            </Text>
            {mode === 'MPIN' ? <Text style={{ marginTop: 12, color: COLORS.muted, fontSize: 18, fontWeight: '400', letterSpacing: 0.3, textAlign: 'center' }}>
              {rememberedAccount && !differentUser
                ? `Welcome ${rememberedAccount.name.toLocaleUpperCase()}!`
                : differentUser
                  ? 'Sign in with your registered mobile number'
                  : 'Select an account to continue'}
            </Text> : <Muted>{mode === 'RESET' ? 'Verify your mobile number, then choose a new six-digit code.' : 'For the seeded demo administrator or existing email accounts.'}</Muted>}

            {mode === 'MPIN' ? <>
              {differentUser ? <Field label="Mobile number" value={phone} onChangeText={handlePhone} keyboardType="phone-pad" maxLength={10} autoComplete="tel" placeholder="10-digit mobile number" /> : null}
              {hasSelectedAccount ? <>
                <View style={{ gap: 16 }}>
                  <Text style={{ color: COLORS.muted, fontSize: 17, textAlign: 'center' }}>Enter mPIN below</Text>
                  <PinSlots value={mpin} onChange={setMpin} label="Six-digit mPIN" disabled={busy} />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <Pressable accessibilityRole="button" onPress={() => setForgotNotice('Password recovery is not configured in this demo. Use Reset mPIN to verify your phone and choose a new sign-in code.')}><Text style={{ color: '#172B59', fontSize: 14, fontWeight: '900' }}>Forgot Password?</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={() => { setMode('RESET'); setError(''); setNotice(''); setForgotNotice(''); setOtpSent(false); }}><Text style={{ color: '#172B59', fontSize: 14, fontWeight: '900' }}>Reset mPIN?</Text></Pressable>
                </View>
                {forgotNotice ? <Notice tone="info">{forgotNotice}</Notice> : null}
                {error ? <Notice tone="error">{error}</Notice> : null}
                {notice ? <Notice tone="success">{notice}</Notice> : null}
                <AppButton title="Sign in securely" onPress={() => void submitMpin()} loading={busy} disabled={!PHONE_RE.test(phone) || !PIN_RE.test(mpin)} />
              </> : <Text style={{ paddingVertical: 20, color: COLORS.muted, fontSize: 14, lineHeight: 21, textAlign: 'center' }}>
                {differentUser
                  ? 'Enter the mobile number linked to your existing RailOne account to continue with your mPIN.'
                  : 'This device has no saved account. Use the account-selection option below, or register a new account.'}
              </Text>}
            </> : null}

            {mode === 'RESET' ? <>
              <Field label="Mobile number" value={phone} onChangeText={handlePhone} keyboardType="phone-pad" maxLength={10} autoComplete="tel" placeholder="10-digit mobile number" />
              <AppButton title={otpSent ? 'Resend demo OTP' : 'Send demo OTP'} onPress={() => void sendOtp()} loading={busy} disabled={!PHONE_RE.test(phone)} secondary />
              {otpSent ? <>
                <Field label="Six-digit OTP" value={otp} onChangeText={(value) => setOtp(value.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} autoComplete="sms-otp" placeholder="Code from the API terminal" />
                <Field label="New six-digit mPIN" value={newMpin} onChangeText={(value) => setNewMpin(value.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} secureTextEntry placeholder="Six digits" />
                <Field label="Confirm mPIN" value={confirmMpin} onChangeText={(value) => setConfirmMpin(value.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} secureTextEntry placeholder="Re-enter six digits" />
              </> : null}
              {error ? <Notice tone="error">{error}</Notice> : null}
              {notice ? <Notice tone="info">{notice}</Notice> : null}
              <AppButton title="Save new mPIN" onPress={() => void submitReset()} loading={busy} disabled={!otpSent || !PIN_RE.test(otp) || !PIN_RE.test(newMpin) || newMpin !== confirmMpin} />
              <AppButton title="Back to mPIN login" onPress={() => { setMode('MPIN'); setError(''); setOtp(''); setNewMpin(''); setConfirmMpin(''); setOtpSent(false); }} secondary compact />
            </> : null}

            {mode === 'PASSWORD' ? <>
              <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@example.com" />
              <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" placeholder="Your password" />
              {error ? <Notice tone="error">{error}</Notice> : null}
              <AppButton title="Sign in with email" onPress={() => {
                if (!email.trim() || !password) { setError('Enter your email and password.'); return; }
                setError(''); setBusy(true);
                void login(email.trim().toLowerCase(), password).then(async () => {
                  await clearBiometricMpin();
                  setBiometricStored(false); setBiometricEnabled(false);
                }).catch((reason) => setLoginError(reason, 'Unable to sign in.')).finally(() => setBusy(false));
              }} loading={busy} disabled={!email.trim() || !password} />
              <AppButton title="Back to mPIN login" onPress={() => { setMode('MPIN'); setError(''); }} secondary compact />
            </> : null}
          </View>

          {mode === 'MPIN' && hasSelectedAccount ? <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#94A3B8' }} />
              <Text style={{ color: COLORS.muted, fontSize: 15, fontWeight: '600' }}>Enable biometric?</Text>
              <View style={{ flex: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#94A3B8' }} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
                <ScanFace color="#111827" size={36} strokeWidth={1.7} />
                <Fingerprint color="#111827" size={38} strokeWidth={1.7} />
              </View>
              <Switch
                accessibilityLabel="Enable biometric mPIN unlock"
                value={biometricEnabled}
                onValueChange={(value) => void toggleBiometric(value)}
                disabled={!biometryType}
                trackColor={{ false: '#CBD5E1', true: '#80C7D4' }}
                thumbColor={biometricEnabled ? '#0B547B' : '#FFFFFF'}
              />
            </View>
            <Muted>
              {biometryType
                ? `${biometricName(biometryType)} can unlock an mPIN from this device’s secure keychain. The server still verifies the mPIN and must be online.`
                : 'This device has not reported available biometrics. The option stays off; no biometric check is simulated.'}
            </Muted>
            {biometricStored && biometryType && rememberedAccount && !differentUser ? <AppButton title={`Sign in with ${biometricName(biometryType)}`} onPress={() => void submitBiometric()} loading={busy} secondary /> : null}
          </View> : null}

          <View style={{ alignItems: 'center', gap: 9 }}>
            {mode === 'MPIN' ? <Pressable accessibilityRole="button" onPress={differentUser ? useRememberedUser : useDifferentUser} style={{ minHeight: 46, justifyContent: 'center', paddingHorizontal: 14 }}>
              <Text style={{ color: '#172B59', fontSize: 17, fontWeight: '900' }}>
                {differentUser
                  ? rememberedAccount ? `Back to ${rememberedAccount.name}` : 'Back to sign in'
                  : rememberedAccount ? 'Different User?' : 'Sign in with phone number'}
              </Text>
            </Pressable> : null}
            {mode === 'MPIN' ? <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Register')} style={{ minHeight: 42, justifyContent: 'center' }}>
              <Text style={{ color: COLORS.brandDark, fontSize: 14, fontWeight: '800' }}>New here? Register with phone</Text>
            </Pressable> : null}
            {mode === 'MPIN' ? <Pressable accessibilityRole="button" onPress={() => navigation.navigate('GuestPreview')} style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12 }}>
              <Text style={{ color: COLORS.muted, fontSize: 12, fontWeight: '700' }}>Guest preview · read only</Text><ArrowRight color={COLORS.brand} size={15} />
            </Pressable> : null}
            <Text style={{ color: '#64748B', fontSize: 10, lineHeight: 15, textAlign: 'center' }}>Independent prototype. Bookings and payments are simulated; payment and wallet actions require the server.</Text>
          </View>

          <View style={{ gap: 8 }}>
            <AppButton title={mode === 'PASSWORD' ? 'Use phone and mPIN instead' : 'Email / administrator sign-in'} onPress={() => { setMode(mode === 'PASSWORD' ? 'MPIN' : 'PASSWORD'); setError(''); setNotice(''); }} secondary compact />
            <AppButton title={serverOpen ? 'Hide API server settings' : 'Configure API server'} onPress={() => { setServerOpen((value) => !value); setServerUrl(getApiBaseUrl()); }} secondary compact />
            {serverOpen ? <View style={{ gap: 8, borderRadius: 15, borderWidth: 1, borderColor: '#D9E9EF', backgroundColor: '#F7FCFD', padding: 12 }}>
              <Field label="API base URL" value={serverUrl} onChangeText={setServerUrl} autoCapitalize="none" keyboardType="url" autoCorrect={false} placeholder="https://your-server.example/api" />
              <Muted>For an Android emulator, the default is http://10.0.2.2:4000/api. Use HTTPS for non-local servers. The address is stored on this device; mPINs and session tokens are not stored in app storage.</Muted>
              {serverMessage ? <Notice tone="success">{serverMessage}</Notice> : null}
              {serverError ? <Notice tone="error">{serverError}</Notice> : null}
              <AppButton title="Save server address" onPress={() => void saveServer()} compact />
            </View> : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function LoginScreen({ navigation }: LoginProps) {
  return <MpinEntryScreen<'Login'> navigation={navigation} />;
}

export function SignInScreen({ navigation }: SignInProps) {
  return <MpinEntryScreen<'SignIn'> navigation={navigation} />;
}

export function GuestPreviewScreen({ navigation }: GuestProps) {
  const [stations, setStations] = useState<Station[]>([]);
  const [stationQuery, setStationQuery] = useState('');
  const [stationError, setStationError] = useState('');

  useEffect(() => {
    let alive = true;
    let loadedFromServer = false;
    void readCachedStations().then((cached) => {
      if (alive && !loadedFromServer && cached.length) setStations(cached);
    }).catch(() => undefined);
    void api<{ results: Station[] }>('/stations?limit=500')
      .then((response) => {
        loadedFromServer = true;
        if (alive) { setStations(response.results); setStationError(''); }
        void writeCachedStations(response.results).catch(() => undefined);
      })
      .catch(async (reason) => {
        if (!alive) return;
        const cached = await readCachedStations().catch(() => []);
        if (!alive) return;
        if (cached.length) { setStations((current) => current.length ? current : cached); setStationError('Showing cached public station data. Check current details when online.'); }
        else setStationError(messageOf(reason));
      });
    return () => { alive = false; };
  }, []);

  const normalizedStationQuery = stationQuery.trim().toLocaleLowerCase();
  const stationResults = stations.filter((station) =>
    [station.code, station.name, station.city, station.state ?? ''].some((value) => value.toLocaleLowerCase().includes(normalizedStationQuery)),
  ).slice(0, 8);

  return (
    <Page>
      <BrandIntro />
      <Panel>
        <Text style={{ color: COLORS.brand, fontSize: 11, fontWeight: '900', letterSpacing: 1.2 }}>GUEST PREVIEW · READ ONLY</Text>
        <Text style={{ color: COLORS.brandDark, fontSize: 22, fontWeight: '900' }}>Explore the prototype</Text>
        <Muted>You can view this preview without an account. Guest mode does not create bookings or tickets and cannot access profile, wallet, or payment features.</Muted>
        <Field label="Browse sample stations" value={stationQuery} onChangeText={setStationQuery} placeholder="Name, city, or station code" />
        {stationError ? <Notice tone={stationError.startsWith('Showing cached') ? 'warning' : 'info'}>{stationError}</Notice> : null}
        {stationResults.map((station) => <View key={station.code} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderRadius: 10, backgroundColor: '#EFF8FC', padding: 10 }}><View style={{ flex: 1 }}><Text style={{ color: COLORS.ink, fontSize: 13, fontWeight: '800' }}>{station.name}</Text><Muted>{station.city}{station.state ? `, ${station.state}` : ''}</Muted></View><Text style={{ color: COLORS.brandDark, fontFamily: 'monospace', fontWeight: '900' }}>{station.code}</Text></View>)}
        {!stationResults.length && !stationError ? <Muted>Loading the public sample station catalog…</Muted> : null}
        <Notice tone="info">Any fares, schedules, or availability are examples only—not live railway information.</Notice>
        <Notice tone="warning">A saved booking draft is not a ticket. Payment remains online-only and server-validated.</Notice>
        <AppButton title="Sign in" onPress={() => navigation.navigate('SignIn')} />
        <AppButton title="Create demo account" onPress={() => navigation.navigate('Register')} secondary />
        <AppButton title="Back to welcome" onPress={() => navigation.navigate('Login')} secondary />
      </Panel>
      <Text style={{ color: COLORS.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' }}>Independent prototype · Not an official railway service</Text>
    </Page>
  );
}

export function RegisterScreen({ navigation }: RegisterProps) {
  const { requestPhoneOtp, registerPhone } = useAuth();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [mpin, setMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const changePhone = (value: string) => {
    const nextPhone = value.replace(/\D/g, '').slice(0, 10);
    if (nextPhone !== phone) {
      setOtpSent(false); setOtp(''); setMpin(''); setConfirmMpin(''); setNotice('');
    }
    setPhone(nextPhone);
  };

  const sendOtp = async () => {
    setError(''); setNotice('');
    if (name.trim().length < 2) { setError('Enter your full name.'); return; }
    if (!PHONE_RE.test(phone)) { setError('Enter a valid 10-digit mobile number.'); return; }
    setBusy(true);
    try {
      await requestPhoneOtp(phone, 'REGISTER');
      setOtpSent(true);
      setNotice('Demo OTP generated. Check the API server terminal. SMS delivery is not configured; the code expires in five minutes.');
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : messageOf(reason));
    } finally { setBusy(false); }
  };

  const submit = async () => {
    setError(''); setNotice('');
    if (name.trim().length < 2) { setError('Enter your full name.'); return; }
    if (!PHONE_RE.test(phone)) { setError('Enter a valid 10-digit mobile number.'); return; }
    if (!otpSent || !PIN_RE.test(otp)) { setError('Enter the six-digit OTP from the API server terminal.'); return; }
    if (!PIN_RE.test(mpin)) { setError('mPIN must be exactly six digits.'); return; }
    if (mpin !== confirmMpin) { setError('The mPIN entries do not match.'); return; }
    if (!agreed) { setError('Confirm that you understand this is a demo prototype.'); return; }
    setBusy(true);
    try {
      await registerPhone({ name: name.trim(), phone, otp, mpin });
      // AuthProvider receives the server session. The mPIN is not stored in AsyncStorage.
      await clearBiometricMpin();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : messageOf(reason));
    } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#E9F9FC' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Page topSafeArea={false}>
        <BrandIntro />
        <Panel style={{ borderColor: '#D9EDF3', borderRadius: 24, padding: 18 }}>
          <Text style={{ color: COLORS.brandDark, fontSize: 21, fontWeight: '900', textAlign: 'center' }}>Create your RailOne account</Text>
          <Muted>Verify your mobile number and set a secure six-digit mPIN.</Muted>
          <Field label="Full name" value={name} onChangeText={setName} autoCapitalize="words" placeholder="Your name" />
          <Field label="Mobile number" value={phone} onChangeText={changePhone} keyboardType="phone-pad" maxLength={10} autoComplete="tel" placeholder="10-digit mobile number" />
          <AppButton title={otpSent ? 'Resend demo OTP' : 'Send demo OTP'} onPress={() => void sendOtp()} loading={busy} disabled={name.trim().length < 2 || !PHONE_RE.test(phone)} secondary />
          {otpSent ? <>
            <Field label="Six-digit OTP" value={otp} onChangeText={(value) => setOtp(value.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} autoComplete="sms-otp" placeholder="Code from the API terminal" />
            <Field label="Create six-digit mPIN" value={mpin} onChangeText={(value) => setMpin(value.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} secureTextEntry placeholder="Six digits" />
            <Field label="Confirm mPIN" value={confirmMpin} onChangeText={(value) => setConfirmMpin(value.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} secureTextEntry placeholder="Re-enter six digits" />
          </> : null}
          {notice ? <Notice tone="info">{notice}</Notice> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agreed }} onPress={() => setAgreed((value) => !value)} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 5 }}>
            <View style={{ width: 21, height: 21, alignItems: 'center', justifyContent: 'center', borderRadius: 5, borderWidth: 1.5, borderColor: agreed ? COLORS.brand : '#94A3B8', backgroundColor: agreed ? COLORS.brand : 'white' }}>
              {agreed ? <Text style={{ color: 'white', fontWeight: '900', fontSize: 13 }}>✓</Text> : null}
            </View>
            <Text style={{ flex: 1, color: COLORS.muted, fontSize: 12, lineHeight: 17 }}>I understand this is an independent demo prototype. Bookings and payments are simulated; no real ticket is issued.</Text>
          </Pressable>
          <AppButton title="Verify OTP & create account" onPress={() => void submit()} loading={busy} disabled={!otpSent || !PIN_RE.test(otp) || !PIN_RE.test(mpin) || mpin !== confirmMpin || !agreed} />
          <AppButton title="Already registered? Sign in with mPIN" onPress={() => navigation.navigate('SignIn')} secondary />
        </Panel>
        <Notice tone="warning">OTPs are printed only in the development API server terminal. Production phone registration stays unavailable until an SMS provider is configured.</Notice>
        <Muted>Independent prototype · Not an official railway service</Muted>
      </Page>
    </KeyboardAvoidingView>
  );
}
