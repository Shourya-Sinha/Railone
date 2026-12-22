import React, { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../AuthContext';
import { messageOf } from '../api';
import { getApiBaseUrl, saveApiBaseUrl } from '../config';
import type { RootStackParamList } from '../types';
import { AppButton, COLORS, Field, Muted, Notice, Page, Panel, styles } from '../ui';

type LoginProps = NativeStackScreenProps<RootStackParamList, 'Login'>;
type RegisterProps = NativeStackScreenProps<RootStackParamList, 'Register'>;

function BrandIntro() {
  return (
    <View style={{ alignItems: 'center', gap: 8, marginTop: 16, marginBottom: 8 }}>
      <Image source={require('../../assets/train-icon.png')} style={{ width: 72, height: 72, borderRadius: 22 }} accessibilityLabel="RailwayOne Pro blue train icon" />
      <Text style={{ color: COLORS.ink, fontSize: 24, fontWeight: '900' }}>RailwayOne Pro</Text>
      <Muted>Independent railway-service prototype</Muted>
    </View>
  );
}

export function LoginScreen({ navigation }: LoginProps) {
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
          <AppButton title="Back to sign in" onPress={() => navigation.goBack()} secondary />
        </Panel>
        <Notice tone="warning">New accounts receive test wallet credits in this prototype. They have no monetary value and cannot be used outside this app.</Notice>
        <Muted>By continuing, you acknowledge that this is an independent prototype, not an official railway product.</Muted>
      </Page>
    </KeyboardAvoidingView>
  );
}
