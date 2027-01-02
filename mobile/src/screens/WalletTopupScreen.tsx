import React, { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ArrowLeft, ArrowUpRight, Check, ChevronRight, CircleDollarSign, CreditCard, Info, QrCode, Smartphone, TrainFront } from 'lucide-react-native';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import { api, messageOf } from '../api';
import { useAuth } from '../AuthContext';
import { addOfflineDemoWalletCredit, readCachedWalletBalance } from '../offlineQueue';
import type { PaymentInput, RootStackParamList } from '../types';
import { Field, Notice } from '../ui';

const BRAND = '#0867F5';
const INK = '#152D5E';
const PALE = '#F4F5F6';
type Step = 'amount' | 'make-payment' | 'upi-methods' | 'other-methods' | 'card-details';
type MainMethod = 'upi' | 'other';
type UpiOption = 'app' | 'qr' | 'bhim';

const UPI_OPTIONS: { value: Exclude<UpiOption, 'bhim'>; title: string; Icon: typeof Smartphone }[] = [
  { value: 'app', title: 'Pay by any UPI App', Icon: Smartphone },
  { value: 'qr', title: 'Pay by UPI QR', Icon: QrCode },
];

function rupees(value: number) {
  return `₹ ${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function UpiMark() {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
    <View style={{ width: 26, height: 26, alignItems: 'center', justifyContent: 'center' }}>
      <ArrowUpRight size={21} color="#D99100" strokeWidth={3} />
      <View style={{ position: 'absolute', right: 1, bottom: 1 }}><ArrowUpRight size={10} color="#378650" strokeWidth={3} /></View>
    </View>
    <Text style={{ color: '#51555C', fontSize: 21, fontWeight: '900', fontStyle: 'italic', letterSpacing: -1 }}>UPI</Text>
  </View>;
}

function PaymentHeader({ title, subtitle, onBack }: { title: string; subtitle: string; onBack: () => void }) {
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: BRAND }}>
    <View style={{ minHeight: 86, flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: BRAND }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={{ width: 54, height: 54, borderWidth: 1, borderColor: 'rgba(255,255,255,0.8)', borderRadius: 28, alignItems: 'center', justifyContent: 'center' }}>
        <ArrowLeft size={24} color="white" />
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={{ color: 'white', fontSize: 22, fontWeight: '700' }}>{title}</Text>
        {subtitle ? <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 15, marginTop: 1 }}>{subtitle}</Text> : null}
      </View>
    </View>
  </SafeAreaView>;
}

export function WalletTopupScreen({ onClose, onWalletUpdated }: { onClose?: () => void; onWalletUpdated?: () => void } = {}) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, refresh } = useAuth();
  const insets = useSafeAreaInsets();
  const orderRef = useRef(`RW1-DEMO-${Date.now().toString().slice(-8)}`).current;
  const [step, setStep] = useState<Step>('amount');
  const [amount, setAmount] = useState('');
  const [mainMethod, setMainMethod] = useState<MainMethod>('upi');
  const [upiOption, setUpiOption] = useState<UpiOption>('app');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const amountRupees = Number(amount);
  const validAmount = Number.isInteger(amountRupees) && amountRupees >= 100 && amountRupees <= 10000;
  const cardDigits = cardNumber.replace(/[\s-]/g, '');

  const leave = () => onClose ? onClose() : navigation.goBack();
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 'amount') {
        if (!onClose) return false;
        onClose();
        return true;
      }
      if (step === 'make-payment') setStep('amount');
      else if (step === 'upi-methods' || step === 'other-methods') setStep('make-payment');
      else setStep('other-methods');
      return true;
    });
    return () => subscription.remove();
  }, [onClose, step]);

  const submitTopup = async (payment: PaymentInput) => {
    setBusy(true);
    setError('');
    try {
      const result = await api<{ balancePaise: number; txnRef: string }>('/wallet/topup', {
        method: 'POST',
        body: { amountRupees, payment },
      });
      await refresh();
      onWalletUpdated?.();
      Alert.alert('Demo top-up complete', `${rupees(amountRupees)} in non-monetary test credits was added to your server wallet. No real money was moved. Reference: ${result.txnRef}.`, [{ text: 'Done', onPress: leave }]);
    } catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  };

  const submitOfflineDemoTopup = async () => {
    if (!validAmount) { setError('Enter an amount between ₹100 and ₹10,000.'); return; }
    if (!user) { setError('Sign in before adding offline demo credits.'); return; }
    setBusy(true);
    setError('');
    try {
      const cached = await readCachedWalletBalance(user.id).catch(() => null);
      const serverBalancePaise = cached?.balancePaise ?? user.walletBalancePaise;
      await addOfflineDemoWalletCredit(user.id, amountRupees * 100, serverBalancePaise);
      onWalletUpdated?.();
      Alert.alert(
        'Offline demo credits added',
        `${rupees(amountRupees)} in simulated credits was saved on this device only. It was not sent to the server and cannot pay an online booking.`,
        [{ text: 'Done', onPress: leave }],
      );
    } catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  };

  const submitCard = () => {
    if (!/^\d{12,19}$/.test(cardDigits) || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry) || !/^\d{3}$/.test(cvv)) {
      setError('Enter a valid sandbox card number, expiry (MM/YY), and 3-digit test CVV.');
      return;
    }
    void submitTopup({ method: 'DEMO_CARD', cardNumber: cardDigits, expiry, cvv });
  };

  const selectTopupAmount = (value: number) => {
    setAmount(String(value));
    setError('');
  };

  if (step === 'amount') return (
    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.52)' }}>
      <StatusBar barStyle="dark-content" />
      <Pressable accessibilityRole="button" accessibilityLabel="Close Add Money" onPress={leave} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View accessibilityViewIsModal style={{ maxHeight: '78%', borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: 'white', paddingHorizontal: 25, paddingTop: 23, paddingBottom: Math.max(insets.bottom, 12) + 13 }}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 1 }}>
            <Text style={{ color: INK, fontSize: 21, fontWeight: '800', marginBottom: 15 }}>Add Money</Text>
            <TextInput
              accessibilityLabel="Enter amount in rupees"
              value={amount}
              onChangeText={(value) => { setAmount(value.replace(/\D/g, '').slice(0, 5)); setError(''); }}
              keyboardType="number-pad"
              placeholder="Enter Amount (₹)"
              placeholderTextColor="#92949A"
              returnKeyType="done"
              style={{ minHeight: 54, borderWidth: 1.5, borderColor: '#B7DDE7', borderRadius: 8, paddingHorizontal: 18, color: '#20242A', fontSize: 16 }}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6, marginTop: 19 }}>
              {[500, 1000, 1500, 2000].map((value) => <Pressable key={value} accessibilityRole="button" accessibilityLabel={`Add ₹${value}`} onPress={() => selectTopupAmount(value)} style={{ flex: 1, minHeight: 39, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: amount === String(value) ? '#8A8D93' : '#E1E2E5', borderRadius: 24, backgroundColor: amount === String(value) ? '#F5F6F8' : 'white' }}>
                <Text style={{ color: '#50535A', fontSize: 12, fontWeight: '500' }}>+₹{value}</Text>
              </Pressable>)}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 21 }}>
              <Info size={17} color="#7282A8" fill="#7282A8" />
              <Text style={{ flex: 1, color: '#38435A', fontSize: 12, lineHeight: 17 }}>R-Wallet balance cannot be transferred or withdrawn.</Text>
            </View>
            <Notice tone="warning">Offline demo top-ups are saved on this device only. They are not server wallet funds and cannot pay online bookings.</Notice>
            {error ? <Text accessibilityRole="alert" style={{ color: '#B42318', fontSize: 12, marginTop: 9 }}>{error}</Text> : null}
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => {
              if (!validAmount) { setError('Enter an amount between ₹100 and ₹10,000.'); return; }
              setError('');
              setMainMethod('upi');
              setStep('make-payment');
            }} style={{ minHeight: 51, alignItems: 'center', justifyContent: 'center', borderRadius: 28, backgroundColor: BRAND, marginTop: 17, opacity: busy ? 0.65 : 1 }}>
              <Text style={{ color: 'white', fontSize: 16, fontWeight: '500' }}>Add</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={busy} onPress={() => void submitOfflineDemoTopup()} style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 28, borderWidth: 1, borderColor: BRAND, backgroundColor: 'white', marginTop: 10, opacity: busy ? 0.65 : 1 }}>
              <Text style={{ color: BRAND, fontSize: 14, fontWeight: '700' }}>{busy ? 'Adding local credits…' : 'Add offline demo credits'}</Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  );

  if (step === 'make-payment') return (
    <View style={{ flex: 1, backgroundColor: PALE }}>
      <StatusBar barStyle="light-content" />
      <PaymentHeader title="Make Payment" subtitle={`Pay ${rupees(amountRupees)}`} onBack={() => setStep('amount')} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 15, paddingTop: 28, paddingBottom: Math.max(insets.bottom, 18) + 24 }}>
        <View style={{ overflow: 'hidden', borderWidth: 1, borderColor: '#C9CCD0', borderRadius: 27, backgroundColor: '#F8F8F8' }}>
          <Pressable accessibilityRole="radio" accessibilityLabel="UPI" accessibilityState={{ selected: mainMethod === 'upi' }} onPress={() => setMainMethod('upi')} style={{ minHeight: 86, flexDirection: 'row', alignItems: 'center', gap: 24, paddingHorizontal: 30, backgroundColor: mainMethod === 'upi' ? '#F0F9FC' : '#F8F8F8' }}>
            <UpiMark />
            <View style={{ flex: 1 }} />
            <ChevronRight size={22} color="#252A31" />
          </Pressable>
          <View style={{ height: 1, borderBottomWidth: 1, borderStyle: 'dashed', borderColor: '#B7BBC0', marginHorizontal: 2 }} />
          <Pressable accessibilityRole="radio" accessibilityLabel="Other Payment Methods" accessibilityState={{ selected: mainMethod === 'other' }} onPress={() => setMainMethod('other')} style={{ minHeight: 86, flexDirection: 'row', alignItems: 'center', gap: 21, paddingHorizontal: 30, backgroundColor: mainMethod === 'other' ? '#F0F9FC' : '#F8F8F8' }}>
            <CreditCard size={27} color="#73777D" strokeWidth={1.8} />
            <Text style={{ flex: 1, color: '#565A60', fontSize: 17, fontWeight: '700' }}>Other Payment Methods</Text>
            <ChevronRight size={22} color="#252A31" />
          </Pressable>
        </View>
        {error ? <View style={{ marginTop: 16 }}><Notice tone="error">{error}</Notice></View> : null}
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => {
          setError('');
          setStep(mainMethod === 'upi' ? 'upi-methods' : 'other-methods');
        }} style={{ minHeight: 60, alignItems: 'center', justifyContent: 'center', borderRadius: 36, backgroundColor: BRAND, marginTop: 30, marginHorizontal: 7, opacity: busy ? 0.65 : 1 }}>
          <Text style={{ color: 'white', fontSize: 18, fontWeight: '500' }}>{mainMethod === 'upi' ? 'Pay Using UPI' : 'Other Payment Methods'}</Text>
        </Pressable>
        <Text style={{ color: '#69727E', fontSize: 12, lineHeight: 18, textAlign: 'center', marginHorizontal: 16, marginTop: 22 }}>Sandbox top-up only. No real payment is processed.</Text>
      </ScrollView>
      <SafeAreaView edges={['bottom', 'left', 'right']} style={{ backgroundColor: PALE }} />
    </View>
  );

  if (step === 'upi-methods') return (
    <View style={{ flex: 1, backgroundColor: 'white' }}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: BRAND }}>
        <View style={{ backgroundColor: BRAND, paddingHorizontal: 18, paddingTop: 13, paddingBottom: 18 }}>
          <View style={{ minHeight: 51, flexDirection: 'row', alignItems: 'center', gap: 13 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back to payment methods" onPress={() => setStep('make-payment')} style={{ width: 39, height: 43, alignItems: 'center', justifyContent: 'center' }}><ArrowLeft size={24} color="white" /></Pressable>
            <View style={{ width: 40, height: 40, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' }}><TrainFront size={25} color="white" /></View>
            <View style={{ flex: 1 }}><Text style={{ color: 'white', fontSize: 19, fontWeight: '800' }}>RailwayOne Pro</Text><Text style={{ color: 'rgba(255,255,255,0.78)', fontSize: 10, fontWeight: '700', letterSpacing: 1 }}>DEMO PAYMENT</Text></View>
          </View>
          <View style={{ marginTop: 15, borderRadius: 15, backgroundColor: 'white', paddingHorizontal: 15, paddingVertical: 13 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}><Text style={{ color: '#92969B', fontSize: 13 }}>Demo Order ID</Text><Text numberOfLines={1} style={{ color: '#6F747A', fontSize: 13, letterSpacing: 1 }}>{orderRef}</Text></View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 7 }}><Text style={{ color: '#333940', fontSize: 14, fontWeight: '600' }}>Total Amount</Text><Text style={{ color: '#333940', fontSize: 14, fontWeight: '700' }}>{rupees(amountRupees)}</Text></View>
          </View>
        </View>
      </SafeAreaView>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 17, paddingTop: 23, paddingBottom: Math.max(insets.bottom, 16) + 26 }}>
        <Text style={{ color: '#252A30', fontSize: 19, fontWeight: '800', marginBottom: 14 }}>Payment Methods</Text>
        <View style={{ borderWidth: 1, borderColor: '#E0E2E5', borderRadius: 21, backgroundColor: 'white', overflow: 'hidden' }}>
          <View style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 19, borderBottomWidth: 1, borderColor: '#ECEDEF' }}>
            <UpiMark />
            <Text style={{ color: '#777D83', fontSize: 11, fontWeight: '600', letterSpacing: 0.7 }}>SANDBOX</Text>
          </View>
          <View style={{ paddingHorizontal: 16, paddingTop: 13, gap: 11 }}>
            {UPI_OPTIONS.map(({ value, title, Icon }) => {
              const selected = upiOption === value;
              return <Pressable key={value} accessibilityRole="radio" accessibilityLabel={title} accessibilityState={{ selected }} onPress={() => { setUpiOption(value); setError(''); }} style={{ minHeight: 61, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 14, borderWidth: 1, borderColor: selected ? '#9BBEFF' : '#E3E5E7', borderRadius: 13, backgroundColor: selected ? '#FAFCFF' : 'white' }}>
                <View style={{ width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F6F7F8' }}><Icon size={19} color="#58616B" /></View>
                <Text style={{ flex: 1, color: '#454B52', fontSize: 14, fontWeight: '600' }}>{title}</Text>
                {selected ? <View style={{ width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: BRAND }}><Check size={12} color="white" strokeWidth={3} /></View> : <ChevronRight size={20} color="#4A5057" />}
              </Pressable>;
            })}
          </View>
          <View style={{ height: 1, borderBottomWidth: 1, borderStyle: 'dashed', borderColor: '#E2E4E6', marginTop: 13, marginHorizontal: 2 }} />
          <Pressable accessibilityRole="radio" accessibilityLabel="BHIM" accessibilityState={{ selected: upiOption === 'bhim' }} onPress={() => { setUpiOption('bhim'); setError(''); }} style={{ minHeight: 75, flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 18, backgroundColor: upiOption === 'bhim' ? '#FAFCFF' : 'white' }}>
            <View style={{ width: 35, height: 35, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7F7F8' }}><CircleDollarSign size={21} color="#656C73" /></View>
            <View style={{ flex: 1 }}><Text style={{ color: '#343A41', fontSize: 15, fontWeight: '600' }}>BHIM</Text><Text style={{ color: '#858B92', fontSize: 10, marginTop: 3 }}>Sandbox UPI selection · no real payment connection</Text></View>
            {upiOption === 'bhim' ? <View style={{ width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: BRAND }}><Check size={12} color="white" strokeWidth={3} /></View> : <ChevronRight size={20} color="#4A5057" />}
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginTop: 14, paddingHorizontal: 2 }}>
          <Info size={17} color="#7583A2" />
          <Text style={{ flex: 1, color: '#667085', fontSize: 11, lineHeight: 16 }}>This is a sandbox simulation. No UPI app, QR payment, bank, or external payment service is contacted.</Text>
        </View>
        {error ? <View style={{ marginTop: 12 }}><Notice tone="error">{error}</Notice></View> : null}
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void submitTopup({ method: 'DEMO_UPI', upiId: 'success@demoupi' })} style={{ minHeight: 55, alignItems: 'center', justifyContent: 'center', borderRadius: 30, backgroundColor: BRAND, marginTop: 20, opacity: busy ? 0.65 : 1 }}>
          <Text style={{ color: 'white', fontSize: 16, fontWeight: '700' }}>{busy ? 'Processing sandbox top-up…' : `Simulate ${upiOption === 'bhim' ? 'BHIM' : UPI_OPTIONS.find((item) => item.value === upiOption)?.title}`}</Text>
        </Pressable>
        <View style={{ marginTop: 'auto', paddingTop: 52, alignItems: 'center' }}>
          <Text style={{ color: '#92969B', fontSize: 10, fontStyle: 'italic', letterSpacing: 1 }}>POWERED BY</Text>
          <Text style={{ color: '#4B5360', fontSize: 13, fontWeight: '800', letterSpacing: 1, marginTop: 7 }}>RAILWAYONE PRO · SANDBOX</Text>
        </View>
      </ScrollView>
    </View>
  );

  if (step === 'other-methods') return (
    <View style={{ flex: 1, backgroundColor: PALE }}>
      <StatusBar barStyle="light-content" />
      <PaymentHeader title="Other Payment Methods" subtitle={`Pay ${rupees(amountRupees)}`} onBack={() => setStep('make-payment')} />
      <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 27, paddingBottom: Math.max(insets.bottom, 16) + 24 }}>
        <Text style={{ color: INK, fontSize: 18, fontWeight: '800', marginBottom: 13 }}>Choose a demo method</Text>
        <Pressable accessibilityRole="radio" accessibilityState={{ selected: true }} onPress={() => setStep('card-details')} style={{ minHeight: 81, flexDirection: 'row', alignItems: 'center', gap: 15, paddingHorizontal: 18, borderRadius: 18, borderWidth: 1, borderColor: '#D8DCE1', backgroundColor: 'white' }}>
          <CreditCard size={27} color="#717882" />
          <View style={{ flex: 1 }}><Text style={{ color: '#363C44', fontSize: 16, fontWeight: '700' }}>Test card</Text><Text style={{ color: '#858B92', fontSize: 11, marginTop: 3 }}>Sandbox only · no real card is charged</Text></View>
          <ChevronRight size={22} color="#363C44" />
        </Pressable>
        <View style={{ marginTop: 16 }}><Notice tone="warning">Only documented test card values are accepted. Never enter a real card number.</Notice></View>
        <Pressable accessibilityRole="button" onPress={() => setStep('card-details')} style={{ minHeight: 55, alignItems: 'center', justifyContent: 'center', borderRadius: 30, backgroundColor: BRAND, marginTop: 17 }}><Text style={{ color: 'white', fontSize: 16, fontWeight: '700' }}>Continue with test card</Text></Pressable>
      </ScrollView>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: PALE }}>
      <StatusBar barStyle="light-content" />
      <PaymentHeader title="Test Card" subtitle={`Pay ${rupees(amountRupees)}`} onBack={() => setStep('other-methods')} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, paddingTop: 24, paddingBottom: Math.max(insets.bottom, 16) + 24 }}>
        <Notice tone="warning">Sandbox card only. Use 4111 1111 1111 1111, expiry 12/30, CVV 123. No real card is charged.</Notice>
        <Field label="Test card number" value={cardNumber} onChangeText={(value) => setCardNumber(value.replace(/[^\d ]/g, '').slice(0, 19))} keyboardType="number-pad" placeholder="4111 1111 1111 1111" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Field style={{ flex: 1 }} label="Expiry (MM/YY)" value={expiry} onChangeText={(value) => { const digits = value.replace(/\D/g, '').slice(0, 4); setExpiry(digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits); }} keyboardType="number-pad" maxLength={5} placeholder="12/30" />
          <Field style={{ flex: 1 }} label="Test CVV" value={cvv} onChangeText={(value) => setCvv(value.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" secureTextEntry placeholder="123" />
        </View>
        {error ? <View style={{ marginTop: 11 }}><Notice tone="error">{error}</Notice></View> : null}
        <Pressable accessibilityRole="button" disabled={busy} onPress={submitCard} style={{ minHeight: 55, alignItems: 'center', justifyContent: 'center', borderRadius: 30, backgroundColor: BRAND, marginTop: 18, opacity: busy ? 0.65 : 1 }}><Text style={{ color: 'white', fontSize: 16, fontWeight: '700' }}>{busy ? 'Processing sandbox top-up…' : 'Simulate card payment'}</Text></Pressable>
      </ScrollView>
    </View>
  );
}
