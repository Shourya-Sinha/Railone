import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Clock, Radio, TrainFront } from 'lucide-react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api, messageOf } from '../api';
import { StationPicker, useStations } from './BookingScreens';
import type { RootStackParamList, Station, TrainSearch } from '../types';
import { AppButton, COLORS, Field, formatDate, Muted, Notice, Page, Panel, SectionTitle } from '../ui';

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function ReservedScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'Reserved'>>();
  const { stations, error: stationError } = useStations();
  const routeFrom = route.params?.from;
  const routeTo = route.params?.to;
  const routeDate = route.params?.date;
  const [from, setFrom] = useState<Station | null>(null);
  const [to, setTo] = useState<Station | null>(null);
  const [date, setDate] = useState(() => {
    const d = new Date(); d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [result, setResult] = useState<TrainSearch | null>(null);
  const [filter, setFilter] = useState('ALL');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!stations.length) return;
    const fromMatch = routeFrom ? stations.find((station) => station.code === routeFrom) : undefined;
    const toMatch = routeTo ? stations.find((station) => station.code === routeTo) : undefined;
    setFrom((current) => fromMatch ?? current ?? stations.find((station) => station.code === 'BKG') ?? stations[0] ?? null);
    setTo((current) => toMatch ?? current ?? stations.find((station) => station.code === 'DNR') ?? stations[1] ?? null);
    if (routeDate) setDate(routeDate);
  }, [stations, routeFrom, routeTo, routeDate]);

  const searchTrains = async () => {
    if (!from || !to) { setError('Choose both stations.'); return; }
    if (from.code === to.code) { setError('Choose two different stations.'); return; }
    const parsedDate = new Date(`${date}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) { setError('Enter a valid date in YYYY-MM-DD format.'); return; }
    const today = new Date();
    const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const diff = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${todayString}T00:00:00Z`)) / 86_400_000;
    if (diff < 0 || diff > 60) { setError('Choose a date from today through 60 days ahead.'); return; }
    setBusy(true); setError(''); setResult(null);
    const params = new URLSearchParams({ from: from.code, to: to.code, date, mode: 'reserved' });
    try {
      const response = await api<TrainSearch>(`/trains/search?${params.toString()}`);
      setResult(response); setFilter('ALL');
    } catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  };

  const classes = useMemo(() => Array.from(new Set((result?.trains ?? []).flatMap((train) => train.classes?.map((value) => value.code) ?? []))), [result]);
  const trains = (result?.trains ?? []).filter((train) => filter === 'ALL' || train.classes?.some((value) => value.code === filter));

  return <Page topSafeArea={false} refreshing={busy}>
    <Text style={{ color: COLORS.ink, fontSize: 23, fontWeight: '900' }}>Reserved train search</Text>
    <Notice tone="warning">Search-only prototype: schedules, fares and seat availability are generated sample data. Reserved-ticket booking is not provided.</Notice>
    <Panel>
      {stationError ? <Notice tone="error">{stationError}</Notice> : null}
      <StationPicker label="From" stations={stations} selected={from} onSelect={setFrom} omit={to?.code} />
      <View style={{ alignItems: 'center' }}><AppButton title="⇅  Swap stations" secondary compact onPress={() => { setFrom(to); setTo(from); }} /></View>
      <StationPicker label="To" stations={stations} selected={to} onSelect={setTo} omit={from?.code} />
      <Field label="Journey date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" maxLength={10} />
      <AppButton title="Search sample trains" onPress={() => void searchTrains()} loading={busy} disabled={!from || !to} />
    </Panel>
    {error ? <Notice tone="error">{error}</Notice> : null}
    {result ? <>
      <Notice tone="info">{result.notice} · {result.from.code} → {result.to.code} · {formatDate(result.date)} · ~{result.distanceKm} km geographic estimate.</Notice>
      {classes.length > 1 ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {['ALL', ...classes].map((value) => <Pressable key={value} onPress={() => setFilter(value)} style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 18, backgroundColor: filter === value ? COLORS.brand : 'white' }}><Text style={{ color: filter === value ? 'white' : COLORS.ink, fontWeight: '800', fontSize: 12 }}>{value === 'ALL' ? 'All classes' : value}</Text></Pressable>)}
      </ScrollView> : null}
      {trains.length === 0 ? <Panel><SectionTitle>No reserved trains</SectionTitle><Muted>This generated route has no reserved-service results for the selected date.</Muted></Panel> : null}
      {trains.map((train) => <TrainCard key={train.number} train={train} onStatus={() => navigation.navigate('RunningStatus', { train: train.number, from: train.fromCode, to: train.toCode })} />)}
      <Notice tone="warning">Sample availability and fares are not connected to reservation inventory. Do not rely on these results for travel planning.</Notice>
    </> : null}
  </Page>;
}

function TrainCard({ train, onStatus }: { train: TrainSearch['trains'][number]; onStatus: () => void }) {
  return <Panel>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
      <View style={{ flex: 1 }}><Text style={{ color: COLORS.ink, fontWeight: '900' }}>{train.number} · {train.name}</Text><Muted>{train.type === 'SUPERFAST' ? 'Superfast' : train.type === 'EXPRESS' ? 'Mail / Express' : 'Ordinary'} · {train.stops} stops</Muted></View>
      <Pressable accessibilityRole="button" onPress={onStatus} style={{ alignItems: 'center', justifyContent: 'center', gap: 2, padding: 7 }}><Radio size={18} color={COLORS.brand} /><Text style={{ color: COLORS.brand, fontSize: 10, fontWeight: '800' }}>Status</Text></Pressable>
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View><Text style={{ color: COLORS.ink, fontWeight: '900', fontSize: 18 }}>{train.departure}</Text><Muted>{train.fromCode}</Muted></View>
      <View style={{ flex: 1, alignItems: 'center', gap: 3 }}><Text style={{ color: COLORS.muted, fontSize: 10 }}><Clock size={11} /> {Math.floor(train.durationMin / 60)}h {train.durationMin % 60}m</Text><View style={{ width: '100%', height: 1, backgroundColor: COLORS.line }} /></View>
      <View style={{ alignItems: 'flex-end' }}><Text style={{ color: COLORS.ink, fontWeight: '900', fontSize: 18 }}>{train.arrival}{train.dayOffset > 0 ? ` +${train.dayOffset}` : ''}</Text><Muted>{train.toCode}</Muted></View>
    </View>
    {train.runsOn ? <View style={{ flexDirection: 'row', gap: 5, alignItems: 'center' }}><Muted>Runs:</Muted>{train.runsOn.map((runs, index) => <Text key={`${index}`} style={{ fontSize: 10, fontWeight: '900', color: runs ? COLORS.brand : '#CBD5E1' }}>{DAYS[index]}</Text>)}</View> : null}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {train.classes?.map((item) => <View key={item.code} style={{ minWidth: 112, padding: 9, borderRadius: 11, borderWidth: 1, borderColor: COLORS.line, backgroundColor: '#F8FAFC', gap: 3 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}><Text style={{ color: COLORS.ink, fontWeight: '900' }}>{item.code}</Text><Text style={{ color: COLORS.brandDark, fontWeight: '900' }}>₹{item.fareRupees}</Text></View>
        <Muted>{item.label}</Muted>
        <Text style={{ color: item.availability.status === 'AVAILABLE' ? COLORS.green : item.availability.status === 'RAC' ? COLORS.amber : item.availability.status === 'WAITLIST' ? COLORS.red : COLORS.muted, fontWeight: '900', fontSize: 11 }}>{item.availability.label}</Text>
      </View>)}
      {!train.classes?.length ? <Muted>Reserved classes not listed for this result.</Muted> : null}
    </ScrollView>
  </Panel>;
}
