import React, { useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api, messageOf } from '../api';
import { useAuth } from '../AuthContext';
import type { PageMeta, PaymentInput, RootStackParamList, Transaction } from '../types';
import { AppButton, COLORS, Field, formatDateTime, Loading, Money, Muted, Notice, Page, Panel, SectionTitle } from '../ui';

const FILTERS = [
  ['', 'All'], ['BOOKING_PAYMENT', 'Payments'], ['REFUND', 'Refunds'], ['WALLET_TOPUP', 'Top-ups'],
] as const;

function transactionTitle(transaction: Transaction) {
  if (transaction.type === 'BOOKING_PAYMENT') return 'Ticket payment';
  if (transaction.type === 'REFUND') return 'Cancellation refund';
  return 'Wallet top-up';
}

export function WalletScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { refresh } = useAuth();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [filter, setFilter] = useState<'' | Transaction['type']>('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [topupVisible, setTopupVisible] = useState(false);
  const [amount, setAmount] = useState('500');
  const [method, setMethod] = useState<'DEMO_UPI' | 'DEMO_CARD'>('DEMO_UPI');
  const [upiId, setUpiId] = useState('success@demoupi');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async (requestedPage = 1, append = false) => {
    if (append) setLoadingMore(true); else setLoading(true);
    const params = new URLSearchParams({ page: String(requestedPage), pageSize: '10' });
    if (filter) params.set('type', filter);
    try {
      const response = await api<{ balancePaise: number; transactions: Transaction[]; meta: PageMeta }>(`/wallet?${params.toString()}`);
      setBalance(response.balancePaise);
      setTransactions((current) => append ? [...current, ...response.transactions] : response.transactions);
      setMeta(response.meta); setError('');
    } catch (reason) { setError(messageOf(reason)); }
    finally { setLoading(false); setLoadingMore(false); }
  };
  useFocusEffect(React.useCallback(() => { setPage(1); void load(1); }, [filter]));
  useEffect(() => { if (page > 1) void load(page, true); }, [page]);

  const submitTopup = async () => {
    const rupees = Number(amount);
    if (!Number.isInteger(rupees) || rupees < 100 || rupees > 10000) { setError('Enter a whole amount between ₹100 and ₹10,000.'); return; }
    let payment: PaymentInput;
    if (method === 'DEMO_UPI') {
      if (!/^[a-z0-9._-]{2,64}@[a-z]{2,32}$/i.test(upiId.trim())) { setError('Enter a valid sandbox UPI ID.'); return; }
      payment = { method, upiId: upiId.trim() };
    } else {
      const number = cardNumber.replace(/[\s-]/g, '');
      if (!/^\d{12,19}$/.test(number) || !/^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry) || !/^\d{3}$/.test(cvv)) { setError('Enter a valid test card number, future expiry and 3-digit test CVV.'); return; }
      payment = { method, cardNumber: number, expiry, cvv };
    }
    setBusy(true); setError('');
    try {
      await api('/wallet/topup', { method: 'POST', body: { amountRupees: rupees, payment } });
      setTopupVisible(false); setAmount('500'); setCardNumber(''); setExpiry(''); setCvv('');
      await refresh(); setPage(1); await load(1);
    } catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  };

  return <Page topSafeArea={false} refreshing={busy}>
    <Text style={{ color: COLORS.ink, fontSize: 23, fontWeight: '900' }}>Test wallet</Text>
    <Notice tone="warning">Test credits have no monetary value, cannot be withdrawn and are not real funds. No payment gateway is contacted.</Notice>
    <Panel style={{ backgroundColor: '#0A3E78', borderColor: '#0A3E78' }}>
      <Text style={{ color: '#CFE1FF', fontSize: 12, fontWeight: '800' }}>AVAILABLE TEST BALANCE</Text>
      {balance == null ? <Loading label="Loading balance" /> : <Money paise={balance} large />}
      <Text style={{ color: '#CFE1FF', fontSize: 11 }}>Wallet credits are only stored as non-monetary prototype data.</Text>
      <AppButton title="Add test credits" onPress={() => { setError(''); setTopupVisible(true); }} />
    </Panel>
    <SectionTitle>Transaction history</SectionTitle>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
      {FILTERS.map(([value, label]) => <Pressable key={value} onPress={() => { setFilter(value); setPage(1); }} style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18, backgroundColor: filter === value ? COLORS.brand : 'white' }}><Text style={{ color: filter === value ? 'white' : COLORS.ink, fontSize: 11, fontWeight: '800' }}>{label}</Text></Pressable>)}
    </View>
    {error && !topupVisible ? <Notice tone="error">{error}</Notice> : null}
    {loading ? <Loading /> : transactions.length ? transactions.map((transaction) => {
      const credit = transaction.type !== 'BOOKING_PAYMENT';
      const failed = transaction.status === 'FAILED';
      return <Pressable key={transaction.id} onPress={() => transaction.booking?.id ? navigation.navigate('Ticket', { bookingId: transaction.booking.id }) : undefined} style={{ backgroundColor: 'white', padding: 13, borderRadius: 14, borderWidth: 1, borderColor: COLORS.line, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: failed ? '#FFF1F0' : credit ? '#EAF8F2' : '#EFF6FF', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: failed ? COLORS.red : credit ? COLORS.green : COLORS.brand, fontWeight: '900', fontSize: 17 }}>{failed ? '×' : credit ? '+' : '−'}</Text></View>
        <View style={{ flex: 1 }}><Text style={{ color: COLORS.ink, fontWeight: '800' }}>{transactionTitle(transaction)}{failed ? ' · FAILED' : ''}</Text><Muted>{formatDateTime(transaction.createdAt)} · {String(transaction.meta?.instrument ?? transaction.method.replace('DEMO_', 'Test '))}{transaction.booking ? ` · ${transaction.booking.bookingRef}` : ''}</Muted>{failed && transaction.failureReason ? <Text style={{ color: COLORS.red, fontSize: 11 }}>{transaction.failureReason}</Text> : null}</View>
        <View style={{ alignItems: 'flex-end' }}><Money paise={transaction.amountPaise} />{transaction.balanceAfterPaise != null ? <Muted>Bal ₹{(transaction.balanceAfterPaise / 100).toFixed(2)}</Muted> : null}</View>
      </Pressable>;
    }) : !error ? <Panel><Muted>No transactions match this filter.</Muted></Panel> : null}
    {meta && meta.page < meta.totalPages ? <AppButton title="Load more transactions" secondary onPress={() => setPage((current) => current + 1)} loading={loadingMore} disabled={loadingMore} /> : null}
    <AppButton title="Refresh transactions" secondary onPress={() => { setPage(1); void load(1); }} />

    {topupVisible ? <Panel>
      <SectionTitle>Add non-monetary test credits</SectionTitle>
      <Notice tone="warning">Never enter real payment details. Only sandbox UPI IDs or documented test cards are accepted.</Notice>
      <Field label="Amount (₹100–₹10,000)" value={amount} onChangeText={(value) => setAmount(value.replace(/\D/g, '').slice(0, 5))} keyboardType="number-pad" placeholder="500" />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['DEMO_UPI', 'DEMO_CARD'] as const).map((value) => <Pressable key={value} onPress={() => setMethod(value)} style={{ flex: 1, alignItems: 'center', padding: 10, borderWidth: 1, borderColor: method === value ? COLORS.brand : COLORS.line, borderRadius: 11, backgroundColor: method === value ? '#EFF6FF' : 'white' }}><Text style={{ color: COLORS.ink, fontSize: 12, fontWeight: '800' }}>{value === 'DEMO_UPI' ? 'Test UPI' : 'Test card'}</Text></Pressable>)}
      </View>
      {method === 'DEMO_UPI' ? <>
        <Field label="Sandbox UPI ID" value={upiId} onChangeText={setUpiId} autoCapitalize="none" placeholder="success@demoupi" />
        <Muted>Use success@demoupi to approve or fail@demoupi to simulate a decline.</Muted>
      </> : <>
        <Field label="Test card number" value={cardNumber} onChangeText={(value) => setCardNumber(value.replace(/[^\d ]/g, '').slice(0, 19))} keyboardType="number-pad" placeholder="4111 1111 1111 1111" />
        <Muted>Test only: 4111 1111 1111 1111 approves; 4000 0000 0000 0002 declines. Other numbers are rejected.</Muted>
        <View style={{ flexDirection: 'row', gap: 9 }}>
          <Field style={{ flex: 1 }} label="Expiry (MM/YY)" value={expiry} onChangeText={(value) => { const digits = value.replace(/\D/g, '').slice(0, 4); setExpiry(digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits); }} keyboardType="number-pad" maxLength={5} placeholder="12/30" />
          <Field style={{ flex: 1 }} label="Test CVV" value={cvv} onChangeText={(value) => setCvv(value.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" secureTextEntry placeholder="123" />
        </View>
      </>}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <AppButton title={`Add ₹${Number(amount) || 0} test credits`} onPress={() => void submitTopup()} loading={busy} />
      <AppButton title="Cancel" secondary onPress={() => setTopupVisible(false)} />
    </Panel> : null}
  </Page>;
}
