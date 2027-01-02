import React, { useEffect, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Pressable, Text, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api, messageOf } from '../api';
import { useAuth } from '../AuthContext';
import {
  getOfflineDemoWalletCreditTotalPaise, getOfflineWalletReservationPaise,
  readCachedWalletBalance, readOfflineDemoWalletCredits, writeCachedWalletBalance,
  type OfflineDemoWalletCredit,
} from '../offlineQueue';
import { useOfflineSync } from '../OfflineSyncContext';
import type { PageMeta, RootStackParamList, Transaction } from '../types';
import { AppButton, COLORS, formatDateTime, Loading, Money, Muted, Notice, Page, Panel, SectionTitle } from '../ui';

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
  const { user } = useAuth();
  const { mutations } = useOfflineSync();
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [offlineCredits, setOfflineCredits] = useState<OfflineDemoWalletCredit[]>([]);
  const [balance, setBalance] = useState<number | null>(user?.walletBalancePaise ?? null);
  const [balanceCached, setBalanceCached] = useState(false);
  const [filter, setFilter] = useState<'' | Transaction['type']>('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const offlineCreditsPaise = getOfflineDemoWalletCreditTotalPaise(offlineCredits);
  const totalBalancePaise = balance === null ? null : balance + offlineCreditsPaise;
  const reservedPaise = user && totalBalancePaise !== null
    ? getOfflineWalletReservationPaise(mutations, user.id, totalBalancePaise)
    : 0;
  const availablePaise = totalBalancePaise === null ? null : Math.max(0, totalBalancePaise - reservedPaise);

  const load = async (requestedPage = 1, append = false) => {
    if (append) setLoadingMore(true); else setLoading(true);
    const localCredits = user ? await readOfflineDemoWalletCredits(user.id).catch(() => []) : [];
    setOfflineCredits(localCredits);
    const params = new URLSearchParams({ page: String(requestedPage), pageSize: '10' });
    if (filter) params.set('type', filter);
    try {
      const response = await api<{ balancePaise: number; transactions: Transaction[]; meta: PageMeta }>(`/wallet?${params.toString()}`);
      setBalance(response.balancePaise);
      setBalanceCached(false);
      if (user) await writeCachedWalletBalance(user.id, response.balancePaise).catch(() => undefined);
      setTransactions((current) => append ? [...current, ...response.transactions] : response.transactions);
      setMeta(response.meta);
      setError('');
    } catch (reason) {
      const cached = user ? await readCachedWalletBalance(user.id).catch(() => null) : null;
      if (cached) {
        setBalance(cached.balancePaise);
        setBalanceCached(true);
        setError('');
      } else setError(messageOf(reason));
    }
    finally { setLoading(false); setLoadingMore(false); }
  };
  useFocusEffect(React.useCallback(() => { setPage(1); void load(1); }, [filter, user?.id]));
  useEffect(() => { if (page > 1) void load(page, true); }, [page]);

  return <Page topSafeArea={false} refreshing={loading}>
    <Text style={{ color: COLORS.ink, fontSize: 23, fontWeight: '900' }}>Test wallet</Text>
    <Notice tone="warning">Test credits have no monetary value, cannot be withdrawn and are not real funds. No payment gateway is contacted.</Notice>
    <Panel style={{ backgroundColor: '#0A3E78', borderColor: '#0A3E78' }}>
      <Text style={{ color: '#CFE1FF', fontSize: 12, fontWeight: '800' }}>AVAILABLE TEST BALANCE</Text>
      {availablePaise == null ? <Loading label="Loading balance" /> : <Money paise={availablePaise} large />}
      {reservedPaise > 0 ? <Text style={{ color: '#CFE1FF', fontSize: 11 }}>₹{(reservedPaise / 100).toFixed(2)} held locally for pending booking estimates. Nothing is charged until online payment.</Text> : null}
      {offlineCreditsPaise > 0 ? <Text style={{ color: '#CFE1FF', fontSize: 11 }}>Includes ₹{(offlineCreditsPaise / 100).toFixed(2)} of device-only offline demo credits. They are not in the server wallet and cannot pay online bookings.</Text> : null}
      {balanceCached ? <Text style={{ color: '#CFE1FF', fontSize: 11 }}>Showing the last saved wallet balance. It may be out of date.</Text> : null}
      <Text style={{ color: '#CFE1FF', fontSize: 11 }}>Wallet credits are only stored as non-monetary prototype data.</Text>
      <AppButton title="Add Money" onPress={() => navigation.navigate('WalletTopup')} />
    </Panel>
    {offlineCredits.length ? <Panel>
      <SectionTitle>Offline demo top-ups · this device only</SectionTitle>
      {offlineCredits.slice().reverse().map((credit) => <View key={credit.id} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}><Muted>{formatDateTime(credit.createdAt)}</Muted><Money paise={credit.amountPaise} /></View>)}
      <Muted>These simulated credits are not synchronized to the server.</Muted>
    </Panel> : null}
    <SectionTitle>Transaction history</SectionTitle>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
      {FILTERS.map(([value, label]) => <Pressable key={value} onPress={() => { setFilter(value); setPage(1); }} style={{ paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18, backgroundColor: filter === value ? COLORS.brand : 'white' }}><Text style={{ color: filter === value ? 'white' : COLORS.ink, fontSize: 11, fontWeight: '800' }}>{label}</Text></Pressable>)}
    </View>
    {error ? <Notice tone="error">{error}</Notice> : null}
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
  </Page>;
}
