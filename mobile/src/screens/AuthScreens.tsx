import React, { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowRight, CloudOff, Mail, MapPin, ShieldCheck, TrainFront, UserRoundPlus } from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../AuthContext';
import { api, messageOf } from '../api';
import { readCachedStations, writeCachedStations } from '../offlineQueue';
import { getApiBaseUrl, saveApiBaseUrl } from '../config';
import type { RootStackParamList, Station } from '../types';
import { AppButton, COLORS, Field, Muted, Notice, Page, Panel, styles } from '../ui';

type LoginProps = NativeStackScreenProps<RootStackParamList, 'Login'>;
type SignInProps = NativeStackScreenProps<RootStackParamList, 'SignIn'>;
type RegisterProps = NativeStackScreenProps<RootStackParamList, 'Register'>;
type GuestProps = NativeStackScreenProps<RootStackParamList, 'GuestPreview'>;

const WELCOME_SLIDES = [
  { icon: TrainFront, title: 'Explore sample journeys', body: 'Browse station routes and simulated travel tools.' },
  { icon: MapPin, title: 'Find a sample station', body: 'Search public station names, cities, and codes.' },
  { icon: CloudOff, title: 'Offline-aware by design', body: 'Saved changes stay drafts until the server validates them.' },
  { icon: ShieldCheck, title: 'Prototype, clearly labeled', body: 'No real bookings, tickets, or payments are issued.' },
];

function BrandIntro() {
  return (
    <View style={{ alignItems: 'center', gap: 4, marginTop: 10, marginBottom: 8 }}>
      <View style={{ alignItems: 'center', flexDirection: 'row', gap: 10 }}>
        <Image source={require('../../assets/train-icon.png')} style={{ width: 48, height: 48, borderRadius: 15 }} accessibilityLabel="RailwayOne Pro blue train icon" />
        <Text style={{ color: COLORS.ink, fontSize: 27, letterSpacing: -0.8, fontWeight: '400' }}>
          Railway<Text style={{ fontWeight: '900' }}>One</Text><Text style={{ color: '#F08A24', fontSize: 18, fontWeight: '900' }}> Pro</Text>
        </Text>
      </View>
      <Text style={{ color: COLORS.muted, fontSize: 9, fontWeight: '700', letterSpacing: 2.2 }}>DEMO PROTOTYPE</Text>
    </View>
  );
}

export function LoginScreen({ navigation }: LoginProps) {
  const [activeSlide, setActiveSlide] = useState(0);
  const slide = WELCOME_SLIDES[activeSlide]!;
  const SlideIcon = slide.icon;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#EAF9FE' }}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', gap: 22, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 18 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={{ gap: 15 }}>
          <BrandIntro />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Registered user, login here"
            onPress={() => navigation.navigate('SignIn')}
            style={({ pressed }) => ({ minHeight: 70, borderRadius: 25, borderWidth: 1, borderColor: '#DCEAF0', backgroundColor: 'white', alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 7, paddingHorizontal: 14, opacity: pressed ? 0.85 : 1, elevation: 2 })}
          >
            <Text style={{ color: '#475569', fontSize: 15 }}>Registered user</Text>
            <Text style={{ color: COLORS.brand, fontSize: 16, fontWeight: '900' }}>Login here</Text>
            <ArrowRight color={COLORS.brand} size={20} />
          </Pressable>

          <View style={{ borderRadius: 25, borderWidth: 1, borderColor: '#D4EAF4', backgroundColor: '#DCEFF8', paddingHorizontal: 14, paddingVertical: 17, gap: 12 }}>
            <View style={{ alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
              <UserRoundPlus color={COLORS.brandDark} size={19} />
              <Text style={{ color: COLORS.ink, fontSize: 17, fontWeight: '900' }}>New user registration</Text>
            </View>
            <Text style={{ color: COLORS.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' }}>
              Create a demo account with your name, email, and password.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Create a demo account with name, email, and password"
              onPress={() => navigation.navigate('Register')}
              style={({ pressed }) => ({ minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderRadius: 30, borderWidth: 1, borderColor: '#D7EAF3', backgroundColor: 'white', paddingLeft: 14, paddingRight: 5, opacity: pressed ? 0.85 : 1 })}
            >
              <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Mail color={COLORS.muted} size={19} />
                <Text numberOfLines={1} style={{ color: '#475569', fontSize: 13, fontWeight: '700' }}>Email &amp; password account</Text>
              </View>
              <View style={{ borderRadius: 24, borderWidth: 1, borderColor: '#C8E3EF', backgroundColor: '#EAF8FD', paddingHorizontal: 18, paddingVertical: 10 }}>
                <Text style={{ color: COLORS.brandDark, fontSize: 13, fontWeight: '900' }}>Register</Text>
              </View>
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
              <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.95)' }} />
              <Text style={{ color: COLORS.muted, fontSize: 9, fontWeight: '800', letterSpacing: 0.6 }}>OR EXPLORE WITHOUT AN ACCOUNT</Text>
              <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.95)' }} />
            </View>
          </View>

          <Text style={{ paddingHorizontal: 5, color: COLORS.muted, fontSize: 10, lineHeight: 15, textAlign: 'center' }}>
            Independent demo prototype. Fares, bookings, and payments are simulated.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue as guest, read-only preview"
            onPress={() => navigation.navigate('GuestPreview')}
            style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 26, borderWidth: 1, borderColor: '#B9D8EA', backgroundColor: 'rgba(255,255,255,0.9)', opacity: pressed ? 0.8 : 1 })}
          >
            <MapPin color={COLORS.brand} size={17} />
            <Text style={{ color: '#475569', fontSize: 14 }}>Continue as <Text style={{ color: COLORS.brand, fontWeight: '900' }}>Guest</Text><Text style={{ color: COLORS.muted, fontSize: 11 }}> · read-only</Text></Text>
            <ArrowRight color={COLORS.brand} size={17} />
          </Pressable>
          <Text style={{ color: '#94A3B8', fontSize: 10, fontWeight: '700', textAlign: 'center' }}>RailwayOne Pro · Demo build</Text>
        </View>

        <View style={{ gap: 9 }}>
          <View style={{ minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 13, borderRadius: 23, borderWidth: 1, borderColor: '#D8EDF6', backgroundColor: '#E0F3FB', padding: 14 }} accessibilityLiveRegion="polite">
            <View style={{ width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: 'white' }}>
              <SlideIcon color={COLORS.brandDark} size={27} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: COLORS.brandDark, fontSize: 14, fontWeight: '900' }}>{slide.title}</Text>
              <Text style={{ color: COLORS.muted, fontSize: 12, lineHeight: 17 }}>{slide.body}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }} accessibilityLabel="Prototype information slides">
            {WELCOME_SLIDES.map((item, index) => (
              <Pressable
                key={item.title}
                accessibilityRole="button"
                accessibilityLabel={`Show slide ${index + 1}: ${item.title}`}
                accessibilityState={{ selected: activeSlide === index }}
                onPress={() => setActiveSlide(index)}
                style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: COLORS.brand, backgroundColor: activeSlide === index ? COLORS.brand : 'transparent' }}
              />
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export function SignInScreen({ navigation }: SignInProps) {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showServer, setShowServer] = useState(false);
  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());
  const [serverMessage, setServerMessage] = useState('');
  const [serverError, setServerError] = useState('');

  const submit = async () => {
    setError(''); setBusy(true);
    try { await login(email.trim(), password); }
    catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  };

  const saveServer = async () => {
    setServerMessage(''); setServerError('');
    try { const saved = await saveApiBaseUrl(serverUrl); setServerUrl(saved); setServerMessage('API address saved. Sign in to test the connection.'); }
    catch (reason) { setServerError(messageOf(reason)); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: COLORS.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Page>
        <BrandIntro />
        <Panel>
          <Text style={styles.sectionTitle}>Sign in</Text>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@example.com" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" placeholder="Your password" />
          {error ? <Notice tone="error">{error}</Notice> : null}
          <AppButton title="Continue" onPress={() => void submit()} loading={busy} disabled={!email.trim() || !password} />
          <AppButton title="Create an account" onPress={() => navigation.navigate('Register')} secondary />
          <AppButton title="Back to welcome" onPress={() => navigation.navigate('Login')} secondary compact />
        </Panel>
        <Panel>
          <AppButton title={showServer ? 'Hide API server settings' : 'Configure API server'} onPress={() => { setShowServer((value) => !value); setServerUrl(getApiBaseUrl()); }} secondary compact />
          {showServer ? <>
            <Field label="API base URL" value={serverUrl} onChangeText={setServerUrl} autoCapitalize="none" keyboardType="url" autoCorrect={false} placeholder="https://your-server.example/api" />
            <Muted>For an Android emulator, the default is http://10.0.2.2:4000/api. Use HTTPS for any non-local server. The URL is stored on this device; passwords and session tokens are not stored in app storage.</Muted>
            {serverMessage ? <Notice tone="success">{serverMessage}</Notice> : null}
            {serverError ? <Notice tone="error">{serverError}</Notice> : null}
            <AppButton title="Save server address" onPress={() => void saveServer()} compact />
          </> : null}
        </Panel>
        <Notice tone="warning">
          Prototype only: schedules, fares, account credits and payments are simulated. No real ticket is issued, no real payment is processed, and this app is not affiliated with or approved by Indian Railways, CRIS, IRCTC or RailOne.
        </Notice>
      </Page>
    </KeyboardAvoidingView>
  );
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
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError(''); setBusy(true);
    try { await register({ name: name.trim(), email: email.trim(), phone: phone.trim(), password }); }
    catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: COLORS.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Page topSafeArea={false}>
        <BrandIntro />
        <Panel>
          <Text style={styles.sectionTitle}>Create account</Text>
          <Field label="Full name" value={name} onChangeText={setName} autoCapitalize="words" placeholder="Your name" />
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" />
          <Field label="Mobile (optional)" value={phone} onChangeText={(value) => setPhone(value.replace(/\D/g, '').slice(0, 10))} keyboardType="phone-pad" maxLength={10} placeholder="10-digit number" />
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" placeholder="At least 8 characters, one letter and one number" />
          {error ? <Notice tone="error">{error}</Notice> : null}
          <AppButton title="Create account" onPress={() => void submit()} loading={busy} disabled={name.trim().length < 2 || !email.trim() || password.length < 8} />
          <AppButton title="Back to sign in" onPress={() => navigation.navigate('SignIn')} secondary />
        </Panel>
        <Notice tone="warning">New accounts receive test wallet credits in this prototype. They have no monetary value and cannot be used outside this app.</Notice>
        <Muted>By continuing, you acknowledge that this is an independent prototype, not an official railway product.</Muted>
      </Page>
    </KeyboardAvoidingView>
  );
}
