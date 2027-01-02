import React, { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, Alert, Modal, Pressable, RefreshControl, ScrollView, Share, StatusBar, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowDownUp, ArrowDownWideNarrow, ArrowLeft, ArrowRight, ArrowUpRight, ChevronDown, ChevronRight, Clock, CreditCard, Info, Mic, RefreshCcw, Search, Ticket, TrainFront, Wallet, X, Zap } from 'lucide-react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api, isTemporaryApiFailure, messageOf } from '../api';
import { useOfflineSync } from '../OfflineSyncContext';
import {
  readCachedBookingResponse, readCachedFareQuote, readCachedStations, writeCachedBookingResponse, writeCachedFareQuote,
  writeCachedWalletBalance, writeCachedStations, type OfflineMutation,
} from '../offlineQueue';
import { repriceCachedFare } from '../offlineFare';
import { useAuth } from '../AuthContext';
import { TicketCard } from '../components/TicketCard';
import type { Booking, BookingDetailsResponse, FareQuote, PageMeta, PaymentInput, RootStackParamList, Station, TrainSearch, TrainType } from '../types';
import { AppButton, COLORS, Counter, Field, formatDate, formatDateTime, Loading, Money, Muted, Notice, Page, Panel, SectionTitle, styles } from '../ui';

export const PROTOTYPE_NOTICE = 'Prototype only: this is a simulated booking preview, not an official ticket. No real payment is processed. Not valid for travel or entry to any railway premises.';
const RECENT_JOURNEYS_KEY = 'rw1.recentJourneys';
const RECENT_STATIONS_KEY = 'rw1.recentStations';
type RecentJourney = { from: Station; to: Station };

function isStationSummary(value: unknown): value is Station {
  if (!value || typeof value !== 'object') return false;
  const station = value as Partial<Station>;
  return typeof station.code === 'string' && typeof station.name === 'string' && typeof station.city === 'string';
}

function isRecentJourney(value: unknown): value is RecentJourney {
  if (!value || typeof value !== 'object') return false;
  const journey = value as Partial<RecentJourney>;
  return isStationSummary(journey.from) && isStationSummary(journey.to);
}

async function readRecentStations(): Promise<Station[]> {
  try {
    const parsed: unknown = JSON.parse((await AsyncStorage.getItem(RECENT_STATIONS_KEY)) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isStationSummary).slice(0, 6) : [];
  } catch {
    return [];
  }
}

function stationSummary(station: Station): Station {
  return { code: station.code, name: station.name, city: station.city, ...(station.state ? { state: station.state } : {}) };
}

async function rememberRecentStation(station: Station): Promise<Station[]> {
  const current = await readRecentStations();
  const next = [stationSummary(station), ...current.filter((entry) => entry.code !== station.code)].slice(0, 6);
  await AsyncStorage.setItem(RECENT_STATIONS_KEY, JSON.stringify(next)).catch(() => undefined);
  return next;
}

async function readRecentJourneys(): Promise<RecentJourney[]> {
  try {
    const parsed: unknown = JSON.parse((await AsyncStorage.getItem(RECENT_JOURNEYS_KEY)) ?? '[]');
    return Array.isArray(parsed) ? parsed.filter(isRecentJourney).slice(0, 4) : [];
  } catch {
    return [];
  }
}

async function rememberRecentJourney(journey: RecentJourney): Promise<RecentJourney[]> {
  const current = await readRecentJourneys();
  const next = [
    { from: stationSummary(journey.from), to: stationSummary(journey.to) },
    ...current.filter((entry) => entry.from.code !== journey.from.code || entry.to.code !== journey.to.code),
  ].slice(0, 4);
  await AsyncStorage.setItem(RECENT_JOURNEYS_KEY, JSON.stringify(next)).catch(() => undefined);
  return next;
}

function useToday() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function addDays(date: string, count: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + count);
  return value.toISOString().slice(0, 10);
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function useStations() {
  const [stations, setStations] = useState<Station[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    let loadedFromServer = false;
    void readCachedStations().then((cached) => {
      if (alive && !loadedFromServer && cached.length) setStations(cached);
    }).catch(() => undefined);
    void api<{ results: Station[] }>('/stations?limit=500')
      .then((response) => {
        loadedFromServer = true;
        if (alive) { setStations(response.results); setError(''); }
        void writeCachedStations(response.results).catch(() => undefined);
      })
      .catch(async (reason) => {
        if (!alive) return;
        const cached = await readCachedStations().catch(() => []);
        if (!alive) return;
        if (cached.length) { setStations((current) => current.length ? current : cached); setError(''); }
        else setError(messageOf(reason));
      });
    return () => { alive = false; };
  }, []);
  return { stations, error };
}

export function StationPicker({
  label,
  stations,
  selected,
  onSelect,
  omit,
  variant = 'default',
  placeholder,
}: {
  label: string;
  stations: Station[];
  selected: Station | null;
  onSelect: (station: Station) => void;
  omit?: string;
  variant?: 'default' | 'journey';
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  const [query, setQuery] = useState('');
  const [choices, setChoices] = useState<Station[]>(stations);
  const [recentStations, setRecentStations] = useState<Station[]>([]);
  const [error, setError] = useState('');
  const [searching, setSearching] = useState(false);
  const stationScreenLabel = label === 'From' ? 'Source' : 'Destination';
  const gradientId = `station-search-${label.toLocaleLowerCase().replace(/[^a-z0-9]/g, '-')}`;

  useEffect(() => {
    if (!visible || variant !== 'journey') return;
    let alive = true;
    void readRecentStations().then((items) => { if (alive) setRecentStations(items); });
    return () => { alive = false; };
  }, [visible, variant]);

  useEffect(() => {
    if (!visible) return;
    if (!query.trim()) {
      setChoices(stations);
      setError('');
      setSearching(false);
      return;
    }
    setChoices([]);
    setError('');
    setSearching(true);
    let alive = true;
    const timer = setTimeout(() => {
      void api<{ results: Station[] }>(`/stations?q=${encodeURIComponent(query.trim())}&limit=30`)
        .then((response) => { if (alive) { setChoices(response.results); setError(''); setSearching(false); } })
        .catch((reason) => {
          if (!alive) return;
          const needle = query.trim().toLocaleLowerCase();
          const cached = stations.filter((station) =>
            [station.code, station.name, station.city, station.state ?? ''].some((value) => value.toLocaleLowerCase().includes(needle)),
          );
          setChoices(cached);
          setError(cached.length ? 'Showing cached station matches. Recheck route details when online.' : messageOf(reason));
          setSearching(false);
        });
    }, 220);
    return () => { alive = false; clearTimeout(timer); };
  }, [query, visible, stations]);

  const filtered = choices.filter((station) => station.code !== omit);
  const recentForDisplay = recentStations.map((station) => {
    const match = stations.find((item) => item.code === station.code);
    return { ...match, ...station, state: station.state ?? match?.state };
  });
  const chooseStation = (station: Station) => {
    if (station.code === omit) return;
    void rememberRecentStation(station).then(setRecentStations);
    onSelect(station);
    setVisible(false);
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected ? `${selected.name} (${selected.code})` : placeholder ?? 'Choose station'}`}
        onPress={() => { setQuery(''); setVisible(true); }}
        style={variant === 'journey'
          ? { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7 }
          : { borderWidth: 1, borderColor: COLORS.line, borderRadius: 12, padding: 12, backgroundColor: 'white', minHeight: 66, justifyContent: 'center' }}
      >
        {variant === 'journey' ? <>
          <TrainFront size={25} color="#777A7E" />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: '#579EAA', fontSize: 15, lineHeight: 20 }}>{label}</Text>
            <Text numberOfLines={1} style={{ color: selected ? '#41505F' : '#C7CCD1', fontSize: 15, lineHeight: 20, letterSpacing: 0.4 }}>{selected ? `${selected.name.toLocaleUpperCase()}, ${selected.code}` : placeholder ?? (label === 'From' ? 'Source' : 'Destination')}</Text>
          </View>
        </> : <>
          <Text style={styles.label}>{label}</Text>
          <Text style={{ color: selected ? COLORS.ink : '#94A3B8', fontWeight: '800', fontSize: 15, marginTop: 4 }}>{selected ? `${selected.name} (${selected.code})` : 'Choose station'}</Text>
          {selected ? <Text style={styles.muted}>{selected.city}{selected.state ? `, ${selected.state}` : ''}</Text> : null}
        </>}
      </Pressable>
      <Modal visible={visible} animationType="slide" onRequestClose={() => setVisible(false)} presentationStyle={variant === 'journey' ? 'fullScreen' : undefined}>
        {variant === 'journey' ? (
          <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: 'white' }}>
            <View style={{ height: 72, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 72 }}>
              <Text style={{ color: '#142C5D', fontSize: 19, fontWeight: '900', letterSpacing: 0.1 }}>Search Station</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close station search" onPress={() => setVisible(false)} style={{ position: 'absolute', left: 10, width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: '#D6EDF2', alignItems: 'center', justifyContent: 'center' }}>
                <X size={21} color="#1267B7" />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingTop: 52, paddingBottom: 32 }}>
              <Text style={{ marginLeft: 28, marginBottom: 12, color: '#142C5D', fontSize: 17, fontWeight: '900' }}>{stationScreenLabel}</Text>
              <View style={{ height: 58, marginHorizontal: 10, borderRadius: 31, backgroundColor: 'white', position: 'relative' }}>
                <Svg pointerEvents="none" width="100%" height="100%" viewBox="0 0 360 58" preserveAspectRatio="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
                  <Defs>
                    <SvgLinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
                      <Stop offset="0%" stopColor="#42BDD0" />
                      <Stop offset="100%" stopColor="#4BC78E" />
                    </SvgLinearGradient>
                  </Defs>
                  <Rect x="1" y="1" width="358" height="56" rx="28" fill="white" stroke={`url(#${gradientId})`} strokeWidth="2" />
                </Svg>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14 }}>
                  <Search size={21} color="#7A8085" />
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Select Station"
                    placeholderTextColor="#969A9D"
                    accessibilityLabel={`Search ${stationScreenLabel.toLocaleLowerCase()}`}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="search"
                    style={{ flex: 1, minWidth: 0, height: '100%', padding: 0, color: '#303236', fontFamily: 'serif', fontSize: 16 }}
                  />
                  <Pressable accessibilityRole="button" accessibilityLabel="Voice search unavailable" onPress={() => Alert.alert('Voice search', 'Voice station search is not available in this demo.')} hitSlop={8}>
                    <Mic size={21} color="#7B8085" />
                  </Pressable>
                </View>
              </View>

              {query.trim() ? (
                <View style={{ marginTop: 16, paddingHorizontal: 12 }}>
                  {error ? <Text style={{ color: error.startsWith('Showing cached') ? COLORS.amber : COLORS.red, fontSize: 12, marginBottom: 8 }}>{error}</Text> : null}
                  {searching ? <ActivityIndicator color={COLORS.brand} style={{ marginTop: 20 }} /> : filtered.length ? filtered.map((station) => (
                    <Pressable key={station.code} accessibilityRole="button" accessibilityLabel={`Select ${station.name}, ${station.code}`} onPress={() => chooseStation(station)} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 }}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={{ color: '#303236', fontSize: 15, fontWeight: '500', letterSpacing: 0.3 }}>{station.name.toLocaleUpperCase()} - {station.code}</Text>
                        <Text style={{ marginTop: 2, color: '#969A9D', fontSize: 13 }}>{(station.state ?? station.city).toLocaleUpperCase()}</Text>
                      </View>
                      <ArrowUpRight size={20} color="#81868A" />
                    </Pressable>
                  )) : !error ? <Text style={{ paddingVertical: 24, color: '#7B8085', fontSize: 14, textAlign: 'center' }}>No stations match your search.</Text> : null}
                </View>
              ) : (
                <View style={{ marginTop: 16, paddingHorizontal: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <Clock size={21} color="#142C5D" />
                    <Text style={{ color: '#1C2C4C', fontSize: 15, fontWeight: '600' }}>Recent Station Searches</Text>
                  </View>
                  {recentForDisplay.length ? recentForDisplay.map((station) => (
                    <Pressable key={station.code} disabled={station.code === omit} accessibilityRole="button" accessibilityState={{ disabled: station.code === omit }} accessibilityLabel={`Select recent station ${station.name}, ${station.code}`} onPress={() => chooseStation(station)} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 }}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={{ color: '#303236', fontSize: 15, fontWeight: '500', letterSpacing: 0.3 }}>{station.name.toLocaleUpperCase()} - {station.code}</Text>
                        <Text style={{ marginTop: 2, color: '#969A9D', fontSize: 13 }}>{(station.state ?? station.city).toLocaleUpperCase()}</Text>
                      </View>
                      <ArrowUpRight size={20} color="#81868A" />
                    </Pressable>
                  )) : <Text style={{ paddingHorizontal: 4, paddingVertical: 8, color: '#969A9D', fontSize: 13 }}>Your recent station searches will appear here.</Text>}
                </View>
              )}
            </ScrollView>
          </SafeAreaView>
        ) : (
          <Page>
            <SectionTitle>Choose {label.toLowerCase()}</SectionTitle>
            <Field label="Find a station" value={query} onChangeText={setQuery} placeholder="Station name, city or code" autoCapitalize="characters" />
            {error ? <Notice tone={error.startsWith('Showing cached') ? 'warning' : 'error'}>{error}</Notice> : null}
            {filtered.map((station) => (
              <Pressable key={station.code} onPress={() => chooseStation(station)} style={{ backgroundColor: 'white', borderRadius: 12, borderWidth: 1, borderColor: COLORS.line, padding: 13 }}>
                <Text style={{ fontWeight: '800', color: COLORS.ink }}>{station.name} <Text style={{ color: COLORS.brandDark }}>({station.code})</Text></Text>
                <Muted>{station.city}{station.state ? `, ${station.state}` : ''}</Muted>
              </Pressable>
            ))}
            {!filtered.length && !error ? <Muted>No stations match your search.</Muted> : null}
            <AppButton title="Close" secondary onPress={() => setVisible(false)} />
          </Page>
        )}
      </Modal>
    </>
  );
}

function FarePanel({ fare, warning }: { fare: FareQuote; warning?: string }) {
  return (
    <Panel>
      <SectionTitle>Fare estimate</SectionTitle>
      <Notice>{fare.disclaimer}</Notice>
      {warning ? <Notice tone="warning">{warning}</Notice> : null}
      {fare.distanceKm != null ? <Muted>About {fare.distanceKm} km (geographic estimate, not rail mileage or chargeable distance).</Muted> : null}
      {fare.fareNote ? <Muted>{fare.fareNote}</Muted> : null}
      {fare.lines.map((line, index) => (
        <View key={`${line.label}-${index}`} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={[styles.muted, { flex: 1 }]}>{line.quantity} × {line.label} · <Money paise={line.unitPaise} /></Text>
          <Money paise={line.amountPaise} />
        </View>
      ))}
      {!!fare.paymentDiscountPaise ? <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Muted>Payment method discount ({fare.paymentDiscountPercent ?? 3}%)</Muted>
        <Text style={{ color: COLORS.green, fontWeight: '700' }}>−₹{(fare.paymentDiscountPaise / 100).toFixed(2)}</Text>
      </View> : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderColor: COLORS.line, paddingTop: 10 }}>
        <Text style={styles.sectionTitle}>Total estimate</Text><Money paise={fare.totalPaise} large />
      </View>
    </Panel>
  );
}

function StepBar({ step }: { step: 'journey' | 'passengers' }) {
  const values = ['journey', 'passengers'] as const;
  const active = values.indexOf(step);
  return (
    <View style={{ flexDirection: 'row', gap: 7 }}>
      {values.map((value, index) => (
        <View key={value} style={{ flex: 1, alignItems: 'center', gap: 5 }}>
          <View style={{ height: 6, width: '100%', borderRadius: 6, backgroundColor: index <= active ? COLORS.brand : '#DDE5EF' }} />
          <Text style={{ color: index === active ? COLORS.brandDark : COLORS.muted, fontSize: 10, fontWeight: '800', textTransform: 'capitalize' }}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

export function JourneyScreen({ focused = false }: { focused?: boolean } = {}) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { online, submit } = useOfflineSync();
  const { stations, error: stationError } = useStations();
  const today = useToday();
  const [from, setFrom] = useState<Station | null>(null);
  const [to, setTo] = useState<Station | null>(null);
  const [date, setDate] = useState(today);
  const [adults, setAdults] = useState(1);
  const [children, setChildren] = useState(0);
  const [trainType, setTrainType] = useState<TrainType>('EXPRESS');
  const [step, setStep] = useState<'journey' | 'passengers'>('journey');
  const [fare, setFare] = useState<FareQuote | null>(null);
  const [fareLoading, setFareLoading] = useState(false);
  const [quoteUnavailable, setQuoteUnavailable] = useState(false);
  const [usingCachedFare, setUsingCachedFare] = useState(false);
  const [agree, setAgree] = useState(false);
  const [concessionOpted, setConcessionOpted] = useState(false);
  const [otherTrainTypesVisible, setOtherTrainTypesVisible] = useState(false);
  const [fareBreakdownVisible, setFareBreakdownVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [boardingMode, setBoardingMode] = useState<'outside' | 'at-station'>('outside');
  const [recentJourneys, setRecentJourneys] = useState<RecentJourney[]>([]);

  useEffect(() => {
    if (focused) return;
    if (stations.length && !from) setFrom(stations.find((station) => station.code === 'BKG') ?? stations[0] ?? null);
    if (stations.length && !to) setTo(stations.find((station) => station.code === 'BXR') ?? stations[1] ?? null);
  }, [focused, stations, from, to]);
  useEffect(() => {
    let alive = true;
    void readRecentJourneys().then((journeys) => { if (alive) setRecentJourneys(journeys); });
    return () => { alive = false; };
  }, []);
  const totalPassengers = adults + children;

  const validateJourney = () => {
    if (!from || !to) return 'Choose both departure and destination stations.';
    if (from.code === to.code) return 'Departure and destination must be different.';
    if (!validDate(date)) return 'Enter a valid journey date in YYYY-MM-DD format.';
    if (date < today) return 'Journey date cannot be in the past.';
    if (date > addDays(today, 1)) return 'Unreserved prototype bookings are limited to today or tomorrow.';
    return '';
  };

  useEffect(() => {
    if (step !== 'passengers' || !from || !to) {
      setFareLoading(false);
      return;
    }
    if (totalPassengers < 1 || totalPassengers > 4 || adults < 1) {
      setFare(null);
      setQuoteUnavailable(false);
      setFareLoading(false);
      return;
    }

    let alive = true;
    const fareKey = { type: 'UNRESERVED' as const, from: from.code, to: to.code, trainType };
    setFare(null);
    setFareLoading(true);
    setQuoteUnavailable(false);
    setUsingCachedFare(false);
    setError('');
    void api<{ quote: FareQuote }>('/fares/quote', {
      method: 'POST', body: { type: 'UNRESERVED', from: from.code, to: to.code, journeyDate: date, trainType, adults, children },
    })
      .then((response) => {
        if (alive) setFare(response.quote);
        void writeCachedFareQuote(fareKey, response.quote).catch(() => undefined);
      })
      .catch(async (reason) => {
        if (!alive) return;
        const cached = !online || isTemporaryApiFailure(reason)
          ? await readCachedFareQuote(fareKey).catch(() => null)
          : null;
        if (!alive) return;
        if (cached) {
          setFare(repriceCachedFare(cached, adults, children));
          setQuoteUnavailable(false);
          setUsingCachedFare(true);
          setError('');
        } else {
          setError(messageOf(reason));
          setQuoteUnavailable(!online || isTemporaryApiFailure(reason));
        }
      })
      .finally(() => { if (alive) setFareLoading(false); });

    return () => { alive = false; };
  }, [step, from, to, date, trainType, adults, children, totalPassengers, online]);

  const createBooking = async () => {
    if (!from || !to || (!fare && !(online && quoteUnavailable)) || !agree) return;
    setBusy(true); setError(''); setInfo('');
    try {
      const result = await submit<{ booking: Booking }>('BOOKING_UNRESERVED', {
        from: from.code, to: to.code, journeyDate: date, trainType, adults, children,
      }, { estimatedTotalPaise: fare?.totalPaise });
      if (result.state === 'SYNCED') navigation.navigate('Checkout', { bookingId: result.data.booking.id });
      else setInfo('Saved on this device as a Pending sync draft. It is not a ticket; the server must accept it before online payment is available.');
    } catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  };

  const changed = (update: () => void) => { update(); setFare(null); setQuoteUnavailable(false); setUsingCachedFare(false); setAgree(false); setFareBreakdownVisible(false); setError(''); setInfo(''); };
  const bookNow = () => {
    if (!fare && !(online && quoteUnavailable)) return;
    if (!agree) {
      setError('Please acknowledge that this is a simulated prototype booking.');
      return;
    }
    setError('');
    void createBooking();
  };
  const proceedToBooking = async () => {
    const issue = validateJourney();
    setError(issue);
    if (issue || !from || !to) return;
    setRecentJourneys(await rememberRecentJourney({ from, to }));
    setStep('passengers');
  };
  const checkUpcomingTrains = () => {
    navigation.navigate('Reserved', from && to ? { from: from.code, to: to.code, date } : undefined);
  };
  const closeFocusedScreen = () => {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('MainTabs', { screen: 'Home' });
  };
  const selectRecentJourney = (journey: RecentJourney) => {
    changed(() => { setFrom(journey.from); setTo(journey.to); setDate(today); });
  };

  if (focused && step === 'journey') {
    return (
      <View style={{ flex: 1, backgroundColor: '#F5F5F5' }}>
        <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: 'white' }}>
          <View style={{ height: 72, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 56 }}>
            <Text numberOfLines={1} style={{ color: '#142C5D', fontSize: 19, fontWeight: '900', letterSpacing: 0.1 }}>Unreserved E-Ticket</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close Unreserved E-Ticket" onPress={closeFocusedScreen} style={{ position: 'absolute', right: 14, width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: '#D6EDF2', alignItems: 'center', justifyContent: 'center' }}>
              <X size={20} color="#1267B7" />
            </Pressable>
          </View>
        </SafeAreaView>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 10, paddingTop: 16, paddingBottom: 24 }}>
          {stationError ? <Notice tone="error">{stationError}</Notice> : null}
          <View style={{ minHeight: 462, borderWidth: 1, borderColor: '#DEDEDE', borderRadius: 32, backgroundColor: 'white', padding: 16, justifyContent: 'space-between' }}>
            <View>
              <View accessibilityLabel="Ticket mode" style={{ height: 48, flexDirection: 'row', gap: 4, borderRadius: 14, backgroundColor: '#EDEDED', padding: 4 }}>
                <View accessibilityRole="tab" accessibilityState={{ selected: true }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: 'white' }}>
                  <Text style={{ color: '#246AA9', fontSize: 14, fontWeight: '800' }}>Normal</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="Season ticket, unavailable in this demo" onPress={() => Alert.alert('Season ticket', 'Season tickets are not available in this demo.')} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 11 }}>
                  <Text style={{ color: '#303236', fontSize: 14, fontWeight: '700' }}>Season</Text>
                </Pressable>
              </View>

              <View style={{ flexDirection: 'row', gap: 6, marginTop: 20 }}>
                {([
                  { key: 'outside', label: 'Outside Station' },
                  { key: 'at-station', label: 'At Station' },
                ] as const).map(({ key, label }) => {
                  const active = boardingMode === key;
                  return (
                    <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => setBoardingMode(key)} style={{ height: 44, flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: active ? '#0867F5' : '#D2D2D2', borderRadius: 24, backgroundColor: active ? '#0867F5' : 'white', paddingHorizontal: 7 }}>
                      <Text numberOfLines={1} style={{ color: active ? 'white' : '#82858A', fontSize: 12, fontWeight: '600' }}>{label}</Text>
                      <Info size={16} color={active ? 'rgba(255,255,255,0.9)' : '#C5C8CB'} />
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ position: 'relative', marginTop: 24, paddingRight: 48 }}>
                <View style={{ borderBottomWidth: 1, borderBottomColor: '#E2E3E5' }}>
                  <StationPicker label="From" placeholder="Source" variant="journey" stations={stations} selected={from} onSelect={(value) => changed(() => setFrom(value))} omit={to?.code} />
                </View>
                <StationPicker label="To" placeholder="Destination" variant="journey" stations={stations} selected={to} onSelect={(value) => changed(() => setTo(value))} omit={from?.code} />
                <Pressable accessibilityRole="button" accessibilityLabel="Swap stations" onPress={() => changed(() => { setFrom(to); setTo(from); })} style={{ position: 'absolute', right: 0, top: '50%', marginTop: -21, width: 42, height: 42, borderRadius: 21, backgroundColor: '#C7DEFA', alignItems: 'center', justifyContent: 'center' }}>
                  <ArrowDownUp size={22} color="#1265B6" />
                </Pressable>
              </View>
              {error ? <Text accessibilityRole="alert" style={{ color: '#B42318', fontSize: 12, marginTop: 4 }}>{error}</Text> : null}
            </View>

            <View style={{ marginTop: 30, gap: 10 }}>
              <Pressable accessibilityRole="button" onPress={() => void proceedToBooking()} style={{ height: 50, borderRadius: 26, backgroundColor: '#0867F5', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: 'white', fontSize: 15, fontWeight: '600', letterSpacing: 0.4 }}>Proceed To Book</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={checkUpcomingTrains} style={{ height: 50, borderRadius: 26, borderWidth: 1, borderColor: '#176BB0', backgroundColor: 'white', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#286CA8', fontSize: 15, fontWeight: '600', letterSpacing: 0.3 }}>Check Upcoming Trains</Text>
              </Pressable>
            </View>
          </View>

          <View style={{ marginTop: 40, gap: 12 }}>
            <Text style={{ color: '#142C5D', fontSize: 16, fontWeight: '900' }}>Recent Searches</Text>
            {recentJourneys.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 2 }}>
                {recentJourneys.map((journey) => (
                  <Pressable key={`${journey.from.code}-${journey.to.code}`} accessibilityRole="button" accessibilityLabel={`Use recent route ${journey.from.name} to ${journey.to.name}`} onPress={() => selectRecentJourney(journey)} style={{ width: 160, height: 94, borderRadius: 12, backgroundColor: '#DCEAFF', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 9 }}>
                    <Text numberOfLines={1} style={{ maxWidth: '100%', color: '#263C5C', fontSize: 11, letterSpacing: 0.4 }}>{journey.from.name.toLocaleUpperCase()}, {journey.from.code}</Text>
                    <ArrowDownUp size={16} color="#4A8AC8" />
                    <Text numberOfLines={1} style={{ maxWidth: '100%', color: '#263C5C', fontSize: 11, letterSpacing: 0.4 }}>{journey.to.name.toLocaleUpperCase()}, {journey.to.code}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
          </View>
        </ScrollView>
        <SafeAreaView edges={['bottom', 'left', 'right']} style={{ backgroundColor: '#F5F5F5' }} />
      </View>
    );
  }

  if (step === 'passengers' && from && to) {
    const canBookNow = !!fare || (online && quoteUnavailable);
    return (
      <View style={{ flex: 1, backgroundColor: 'white' }}>
        <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: '#0867F5' }}>
          <View style={{ height: 104, flexDirection: 'row', alignItems: 'center', gap: 18, paddingHorizontal: 20 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back to journey selection" onPress={() => setStep('journey')} style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: 'rgba(255,255,255,0.75)', alignItems: 'center', justifyContent: 'center' }}>
              <ArrowLeft size={22} color="white" />
            </Pressable>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ color: 'white', fontSize: 20, fontWeight: '900', letterSpacing: 0.2 }}>Unreserved Journey</Text>
              <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 2 }}>E-Ticket</Text>
            </View>
          </View>
        </SafeAreaView>

        <View style={{ height: 104, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#EFF9FB', paddingHorizontal: 24 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ color: '#152238', fontSize: 15, fontWeight: '800', letterSpacing: 0.5 }}>{from.name.toLocaleUpperCase()}</Text>
            <Text style={{ color: '#30363B', fontSize: 13, marginTop: 2 }}>{from.code}</Text>
          </View>
          <ArrowRight size={22} color="#B4B9BC" style={{ marginHorizontal: 18 }} />
          <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-end' }}>
            <Text numberOfLines={1} style={{ color: '#152238', fontSize: 15, fontWeight: '800', letterSpacing: 0.5 }}>{to.name.toLocaleUpperCase()}</Text>
            <Text style={{ color: '#30363B', fontSize: 13, marginTop: 2 }}>{to.code}</Text>
          </View>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 30, paddingTop: 18, paddingBottom: 32 }}>
          <Text style={{ color: '#4C5054', fontSize: 15, marginBottom: 12 }}>Train Type</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Train Type" style={{ flexDirection: 'row', gap: 10, marginBottom: 22 }}>
            {([
              { type: 'EXPRESS' as const, label: 'MAIL/EXP' },
              { type: 'ORDINARY' as const, label: 'ORDINARY' },
            ]).map(({ type, label }) => {
              const selected = trainType === type;
              return (
                <Pressable key={type} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => changed(() => setTrainType(type))} style={{ flex: 1, height: 60, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: selected ? '#0867F5' : '#D7D7D7', borderRadius: 32, backgroundColor: selected ? '#0867F5' : 'white', paddingHorizontal: 6 }}>
                  <Text numberOfLines={1} style={{ color: selected ? 'white' : '#7B7E82', fontSize: 12, fontWeight: '700', letterSpacing: 0.5 }}>{label}</Text>
                </Pressable>
              );
            })}
            <Pressable accessibilityRole="button" accessibilityLabel={trainType === 'SUPERFAST' ? 'Superfast, open other train types' : 'Others'} accessibilityState={{ selected: trainType === 'SUPERFAST' }} onPress={() => setOtherTrainTypesVisible(true)} style={{ flex: 1.05, height: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1, borderColor: trainType === 'SUPERFAST' ? '#0867F5' : '#D7D7D7', borderRadius: 32, backgroundColor: trainType === 'SUPERFAST' ? '#0867F5' : 'white', paddingHorizontal: 5 }}>
              <Text numberOfLines={1} style={{ color: trainType === 'SUPERFAST' ? 'white' : '#7B7E82', fontSize: 11, fontWeight: '700', letterSpacing: 0.3 }}>{trainType === 'SUPERFAST' ? 'SUPERFAST' : 'OTHERS'}</Text>
              <ChevronDown size={17} color={trainType === 'SUPERFAST' ? 'white' : '#0867F5'} />
            </Pressable>
          </View>

          <Text style={{ color: '#4C5054', fontSize: 15, marginBottom: 12 }}>Ticket Type</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Ticket Type" style={{ flexDirection: 'row', gap: 12, marginBottom: 22 }}>
            <View accessibilityRole="radio" accessibilityState={{ selected: true }} style={{ minWidth: 150, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 28, backgroundColor: '#0867F5', paddingHorizontal: 20 }}>
              <Text style={{ color: 'white', fontSize: 13, fontWeight: '700', letterSpacing: 0.6 }}>JOURNEY</Text>
            </View>
            {trainType === 'ORDINARY' ? <Pressable accessibilityRole="radio" accessibilityState={{ selected: false }} onPress={() => Alert.alert('', 'Return ticket allowed only for suburban routes', [{ text: 'OK' }])} style={{ minWidth: 138, height: 52, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#D7D7D7', borderRadius: 28, backgroundColor: 'white', paddingHorizontal: 20 }}>
              <Text style={{ color: '#50565B', fontSize: 13, fontWeight: '700', letterSpacing: 0.6 }}>RETURN</Text>
            </Pressable> : null}
          </View>

          <View style={{ gap: 14 }}>
            {([
              { label: 'Adult', value: adults, min: 1, max: 4 - children, setValue: setAdults },
              { label: 'Child', value: children, min: 0, max: 4 - adults, setValue: setChildren },
            ] as const).map(({ label, value, min, max, setValue }) => (
              <View key={label} style={{ height: 68, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: '#D9E9EB', borderRadius: 10, paddingHorizontal: 20 }}>
                <Text style={{ color: '#858A8E', fontSize: 15, fontWeight: '700' }}>{label}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${label}`} disabled={value <= min} onPress={() => changed(() => setValue(Math.max(min, value - 1)))} style={{ width: 30, height: 38, alignItems: 'center', justifyContent: 'center', opacity: value <= min ? 0.35 : 1 }}><Text style={{ color: '#0867F5', fontSize: 28, lineHeight: 32 }}>−</Text></Pressable>
                  <View style={{ minWidth: 42, height: 34, borderRadius: 18, backgroundColor: '#0867F5', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 }}><Text style={{ color: 'white', fontSize: 13, fontWeight: '700' }}>{value}</Text></View>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${label}`} disabled={value >= max} onPress={() => changed(() => setValue(Math.min(max, value + 1)))} style={{ width: 30, height: 38, alignItems: 'center', justifyContent: 'center', opacity: value >= max ? 0.35 : 1 }}><Text style={{ color: '#0867F5', fontSize: 27, lineHeight: 31 }}>+</Text></Pressable>
                </View>
              </View>
            ))}
          </View>
          <Text style={{ color: '#858A8E', fontSize: 13, marginTop: 8, marginBottom: 22 }}>Aged between 5 and 12 years on the day of travel</Text>
          {error ? <Text accessibilityRole="alert" style={{ color: COLORS.red, fontSize: 12, marginTop: -14, marginBottom: 12 }}>{error}</Text> : null}

          <Text style={{ color: '#4C5054', fontSize: 15, marginBottom: 10 }}>Class</Text>
          <View style={{ alignSelf: 'flex-start', height: 46, borderRadius: 24, backgroundColor: '#0867F5', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, marginBottom: 20 }}><Text style={{ color: 'white', fontSize: 13, fontWeight: '700', letterSpacing: 0.5 }}>SECOND</Text></View>

          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: concessionOpted }} onPress={() => setConcessionOpted((value) => !value)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 18 }}>
            <View style={{ width: 24, height: 24, borderWidth: 2, borderColor: concessionOpted ? '#0867F5' : '#8B8F93', borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
              {concessionOpted ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: '#0867F5' }} /> : null}
            </View>
            <Text style={{ color: '#777D82', fontSize: 15 }}>Avail Concession</Text>
          </Pressable>
          {concessionOpted ? <Text style={{ color: COLORS.muted, fontSize: 11, marginTop: -14, marginBottom: 12 }}>Concessions are not applied to this prototype fare.</Text> : null}

          <View style={{ marginHorizontal: -30, backgroundColor: '#EFF9FB', paddingHorizontal: 30, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Ticket size={34} color="#0867F5" />
            <Text style={{ color: '#142C5D', fontSize: 21, fontWeight: '900', flex: 1 }}>Fare</Text>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              {fare ? <Money paise={fare.totalPaise} /> : <Text accessibilityLiveRegion="polite" style={{ color: '#343B43', fontSize: 17, fontWeight: '800' }}>{fareLoading ? '…' : '—'}</Text>}
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: fareBreakdownVisible }} onPress={() => setFareBreakdownVisible(true)} style={{ borderWidth: 1, borderColor: '#8B969D', borderRadius: 15, paddingHorizontal: 11, paddingVertical: 4 }}>
                <Text style={{ color: '#68747A', fontSize: 11 }}>Fare Breakup</Text>
              </Pressable>
            </View>
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', marginTop: 12, marginBottom: 14 }}>
            <Text style={{ color: '#30363B', fontSize: 12, fontStyle: 'italic' }}>By proceeding further you agree to our </Text>
            <Pressable accessibilityRole="link" onPress={() => Alert.alert('Terms & Conditions', 'This prototype booking is simulated and not valid for travel.')}><Text style={{ color: '#236DA8', fontSize: 12, fontWeight: '700', textDecorationLine: 'underline' }}>Terms &amp; Conditions</Text></Pressable>
          </View>
          <View style={{ borderWidth: 1, borderColor: '#D8E7F7', borderRadius: 16, backgroundColor: '#F6FBFF', padding: 12, marginBottom: 14 }}>
            <Text style={{ color: '#142C5D', fontSize: 13, fontWeight: '800' }}>Prototype acknowledgement</Text>
            <Notice tone="warning">This is a simulated booking only. No real payment will be processed and the resulting ticket is not valid for travel.</Notice>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agree }} onPress={() => setAgree((value) => !value)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
              <View style={{ height: 22, width: 22, borderWidth: 2, borderRadius: 6, borderColor: agree ? COLORS.brand : COLORS.line, backgroundColor: agree ? COLORS.brand : 'white', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: 'white', fontWeight: '900' }}>{agree ? '✓' : ''}</Text></View>
              <Text style={{ flex: 1, color: COLORS.ink, fontSize: 13, fontWeight: '700' }}>I understand this prototype creates a simulated journey booking.</Text>
            </Pressable>
          </View>
          {info ? <Notice tone="warning">{info}</Notice> : null}
          <Pressable accessibilityRole="button" disabled={!canBookNow || totalPassengers < 1 || adults < 1 || !agree || busy} onPress={bookNow} style={{ height: 58, borderRadius: 32, backgroundColor: '#0867F5', alignItems: 'center', justifyContent: 'center', opacity: !canBookNow || totalPassengers < 1 || adults < 1 || !agree || busy ? 0.5 : 1 }}>
            <Text style={{ color: 'white', fontSize: 18, fontWeight: '600' }}>{busy ? 'Creating booking…' : 'Book Now'}</Text>
          </Pressable>
        </ScrollView>

        <Modal visible={otherTrainTypesVisible} transparent animationType="slide" onRequestClose={() => setOtherTrainTypesVisible(false)}>
          <View style={{ flex: 1, justifyContent: 'flex-end' }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Close other train types" onPress={() => setOtherTrainTypesVisible(false)} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.42)' }} />
            <View accessibilityViewIsModal style={{ borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: 'white', paddingTop: 12, paddingHorizontal: 20, paddingBottom: 28 }}>
              <View style={{ alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: '#D8D8D8', marginBottom: 18 }} />
              <Text style={{ color: '#142C5D', fontSize: 15, fontWeight: '800', marginBottom: 14 }}>Other train types</Text>
              <Pressable accessibilityRole="button" onPress={() => { changed(() => setTrainType('SUPERFAST')); setOtherTrainTypesVisible(false); }} style={{ height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: '#DCE8EB', borderRadius: 12, paddingHorizontal: 16 }}>
                <Text style={{ color: '#152238', fontSize: 14, fontWeight: '800', letterSpacing: 0.5 }}>SUPERFAST</Text><ArrowRight size={18} color="#0867F5" />
              </Pressable>
            </View>
          </View>
        </Modal>

        <Modal visible={fareBreakdownVisible} transparent animationType="slide" onRequestClose={() => setFareBreakdownVisible(false)}>
          <View style={{ flex: 1, justifyContent: 'flex-end' }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Close fare breakdown" onPress={() => setFareBreakdownVisible(false)} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.42)' }} />
            <View accessibilityViewIsModal style={{ maxHeight: '82%', borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: 'white', paddingTop: 12, paddingHorizontal: 16, paddingBottom: 20 }}>
              <View style={{ alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: '#D8D8D8', marginBottom: 14 }} />
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <Text style={{ color: '#142C5D', fontSize: 17, fontWeight: '900' }}>Fare breakup</Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Close fare breakdown" onPress={() => setFareBreakdownVisible(false)} style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F5F9' }}><X size={18} color="#334155" /></Pressable>
              </View>
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 12 }}>
                {fare ? <FarePanel fare={fare} warning={usingCachedFare ? 'Saved demo estimate from a previous connection. The server recalculates the fare before payment.' : 'This is an indicative prototype estimate, not a railway quote.'} /> : fareLoading ? <Loading label="Calculating fare…" /> : <Notice tone="warning">{online ? 'No saved estimate is available. The server will validate and calculate the amount before payment.' : 'No saved estimate is available. Connect once and estimate this route before going offline so wallet affordability can be checked.'}</Notice>}
              </ScrollView>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  return (
    <Page refreshing={busy}>
      {focused ? (
        <View style={{ height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          <Text numberOfLines={1} style={{ color: '#142C5D', fontSize: 18, fontWeight: '900' }}>Unreserved E-Ticket</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close Unreserved E-Ticket" onPress={closeFocusedScreen} style={{ position: 'absolute', right: 0, width: 40, height: 40, borderRadius: 20, borderWidth: 2, borderColor: '#D6EDF2', alignItems: 'center', justifyContent: 'center', backgroundColor: 'white' }}>
            <X size={20} color="#1267B7" />
          </Pressable>
        </View>
      ) : <Text style={{ color: COLORS.ink, fontSize: 23, fontWeight: '900' }}>Unreserved journey</Text>}
      {!focused ? <Notice tone="warning">{PROTOTYPE_NOTICE}</Notice> : null}
      <StepBar step={step} />
      {step === 'journey' ? <Panel>
        {stationError ? <Notice tone="error">{stationError}</Notice> : null}
        <StationPicker label="From" stations={stations} selected={from} onSelect={(value) => changed(() => setFrom(value))} omit={to?.code} />
        <View style={{ alignItems: 'center', marginVertical: -4 }}><AppButton title="⇅  Swap stations" secondary compact onPress={() => changed(() => { setFrom(to); setTo(from); })} /></View>
        <StationPicker label="To" stations={stations} selected={to} onSelect={(value) => changed(() => setTo(value))} omit={from?.code} />
        <Field label="Journey date" value={date} onChangeText={(value) => changed(() => setDate(value))} placeholder="YYYY-MM-DD" maxLength={10} />
        <Muted>Prototype journeys are limited to today or tomorrow. Set your device date to check the current local date.</Muted>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <AppButton title="Continue to passengers" onPress={() => void proceedToBooking()} disabled={!from || !to} />
      </Panel> : null}

    </Page>
  );
}

export function UnreservedJourneyScreen() {
  return <JourneyScreen focused />;
}

export function PlatformScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { online, onlineAuthenticated, submit } = useOfflineSync();
  const { stations, error: stationError } = useStations();
  const [station, setStation] = useState<Station | null>(null);
  const [persons, setPersons] = useState(1);
  const [fare, setFare] = useState<FareQuote | null>(null);
  const [quoteUnavailable, setQuoteUnavailable] = useState(false);
  const [usingCachedFare, setUsingCachedFare] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  useEffect(() => { if (stations.length && !station) setStation(stations.find((value) => value.code === 'BKG') ?? stations[0] ?? null); }, [stations, station]);

  const estimate = async () => {
    if (!station) return;
    const fareKey = { type: 'PLATFORM' as const, station: station.code };
    setBusy(true); setError(''); setInfo(''); setQuoteUnavailable(false); setUsingCachedFare(false);
    try {
      const response = await api<{ quote: FareQuote }>('/fares/quote', { method: 'POST', body: { type: 'PLATFORM', station: station.code, persons } });
      setFare(response.quote);
      void writeCachedFareQuote(fareKey, response.quote).catch(() => undefined);
    } catch (reason) {
      const cached = !online || isTemporaryApiFailure(reason)
        ? await readCachedFareQuote(fareKey).catch(() => null)
        : null;
      if (cached) {
        setFare(repriceCachedFare(cached, persons, 0));
        setUsingCachedFare(true);
        setError('');
      } else {
        setError(messageOf(reason));
        setQuoteUnavailable(!online || isTemporaryApiFailure(reason));
      }
    }
    finally { setBusy(false); }
  };
  const create = async () => {
    if (!station || !agree || (!fare && !online)) return;
    setBusy(true); setError(''); setInfo('');
    try {
      const result = await submit<{ booking: Booking }>('BOOKING_PLATFORM', { station: station.code, persons }, { estimatedTotalPaise: fare?.totalPaise });
      if (result.state === 'SYNCED') navigation.navigate('Checkout', { bookingId: result.data.booking.id });
      else setInfo('Saved on this device as a Pending sync draft. It is not a ticket; wait for server acceptance before online payment.');
    } catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  };

  return (
    <Page topSafeArea={false} refreshing={busy}>
      <Text style={{ color: COLORS.ink, fontSize: 23, fontWeight: '900' }}>Platform entry</Text>
      <Notice tone="warning">{PROTOTYPE_NOTICE}</Notice>
      <Panel>
        {stationError ? <Notice tone="error">{stationError}</Notice> : null}
        <StationPicker label="Station" stations={stations} selected={station} onSelect={(value) => { setStation(value); setFare(null); setQuoteUnavailable(false); setUsingCachedFare(false); setAgree(false); setInfo(''); }} />
        <Counter label="Visitors" value={persons} min={1} max={4} onChange={(value) => { setPersons(value); setFare(null); setQuoteUnavailable(false); setUsingCachedFare(false); setAgree(false); setInfo(''); }} />
        <Notice>Prototype rule: simulated platform pass is valid for two hours after payment and cannot be cancelled.</Notice>
        <AppButton title="Estimate test charge" onPress={() => void estimate()} loading={busy} disabled={!station} />
      </Panel>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {fare ? <FarePanel fare={fare} warning={usingCachedFare ? 'Saved demo estimate from a previous connection. The server recalculates the fare before payment.' : !online || !onlineAuthenticated ? 'This estimate is for a pending draft. The server validates the station and amount before payment.' : 'Indicative prototype estimate only; this is not a railway quote.'} /> : null}
      {!fare && (quoteUnavailable || !online) ? <Notice tone="warning">{online ? 'No saved estimate is available. If you save a request now, the server validates the station and amount before payment.' : 'Offline booking needs a saved fare estimate to check wallet affordability. Connect once, estimate this station, then you can save multiple drafts without syncing between them.'}</Notice> : null}
      {fare || quoteUnavailable || !online ? <Panel>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: agree }} onPress={() => setAgree((value) => !value)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 }}>
          <View style={{ height: 22, width: 22, borderWidth: 2, borderRadius: 6, borderColor: agree ? COLORS.brand : COLORS.line, backgroundColor: agree ? COLORS.brand : 'white', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: 'white', fontWeight: '900' }}>{agree ? '✓' : ''}</Text></View>
          <Text style={{ flex: 1, color: COLORS.ink, fontSize: 13, fontWeight: '700' }}>I understand this is a simulated platform pass.</Text>
        </Pressable>
        {info ? <Notice tone="warning">{info}</Notice> : null}
        <AppButton title={fare && online && onlineAuthenticated ? 'Continue to test checkout' : 'Save Pending sync draft'} onPress={() => void create()} loading={busy} disabled={!agree || (!fare && !online)} />
      </Panel> : null}
    </Page>
  );
}

export function CheckoutScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'Checkout'>>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, refresh } = useAuth();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [walletPaise, setWalletPaise] = useState(user?.walletBalancePaise ?? 0);
  const [busy, setBusy] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [method, setMethod] = useState<PaymentInput['method'] | null>(null);
  const [instrumentSheet, setInstrumentSheet] = useState<'upi' | 'card' | null>(null);
  const [reviewVisible, setReviewVisible] = useState(false);
  const [upiId, setUpiId] = useState('success@demoupi');
  const [cardNumber, setCardNumber] = useState('');
  const [expiry, setExpiry] = useState('');
  const [cvv, setCvv] = useState('');
  const [nameOnCard, setNameOnCard] = useState('');

  const load = async (showSpinner = true) => {
    if (showSpinner) setBusy(true);
    try {
      const [bookingResponse, walletResponse] = await Promise.all([
        api<BookingDetailsResponse>(`/bookings/${route.params.bookingId}`),
        api<{ balancePaise: number }>('/wallet?pageSize=1').catch(() => null),
      ]);
      setBooking(bookingResponse.booking);
      if (walletResponse) {
        setWalletPaise(walletResponse.balancePaise);
        if (user) await writeCachedWalletBalance(user.id, walletResponse.balancePaise).catch(() => undefined);
      }
      setError('');
    } catch (reason) { setError(messageOf(reason)); }
    finally { if (showSpinner) setBusy(false); }
  };
  useFocusEffect(React.useCallback(() => { void load(); }, [route.params.bookingId]));

  const cleanCard = cardNumber.replace(/[\s-]/g, '');
  const canPay = method === 'WALLET' ||
    (method === 'DEMO_UPI' && /^[a-z0-9._-]{2,64}@[a-z]{2,32}$/i.test(upiId.trim())) ||
    (method === 'DEMO_CARD' && /^\d{12,19}$/.test(cleanCard) && /^(0[1-9]|1[0-2])\/\d{2}$/.test(expiry) && /^\d{3}$/.test(cvv));

  const discountPaise = booking?.type === 'UNRESERVED' && method && method !== 'WALLET'
    ? Math.round(booking.totalPaise * 3 / 100)
    : 0;
  const payablePaise = Math.max(0, (booking?.totalPaise ?? 0) - discountPaise);
  const payableLabel = `₹${(payablePaise / 100).toLocaleString('en-IN', { minimumFractionDigits: discountPaise > 0 ? 2 : 0, maximumFractionDigits: 2 })}`;

  const pay = async (selectedMethod: PaymentInput['method']) => {
    if (!booking) return;
    const payload: PaymentInput = selectedMethod === 'WALLET'
      ? { method: selectedMethod }
      : selectedMethod === 'DEMO_UPI'
        ? { method: selectedMethod, upiId: upiId.trim() }
        : { method: selectedMethod, cardNumber: cleanCard, expiry, cvv, ...(nameOnCard.trim() ? { nameOnCard: nameOnCard.trim() } : {}) };
    setWorking(true); setError('');
    try {
      await api(`/bookings/${booking.id}/pay`, { method: 'POST', body: payload });
      await refresh();
      navigation.replace('Ticket', { bookingId: booking.id, isNew: true });
    } catch (reason) {
      await load(false);
      setError(messageOf(reason));
    } finally { setWorking(false); }
  };

  const continuePayment = () => {
    if (!method) return;
    setError('');
    if (method === 'WALLET') void pay(method);
    else setInstrumentSheet(method === 'DEMO_UPI' ? 'upi' : 'card');
  };

  const confirmInstrument = () => {
    if (!method || !canPay) return;
    const selectedMethod = method;
    setInstrumentSheet(null);
    void pay(selectedMethod);
  };

  const selectMethod = (next: PaymentInput['method']) => {
    setMethod(next);
    setError('');
  };

  if (busy) return <Page topSafeArea={false}><Loading /></Page>;
  if (!booking) return <Page topSafeArea={false}><Notice tone="error">{error || 'Booking was not found.'}</Notice><AppButton title="Back" secondary onPress={() => navigation.goBack()} /></Page>;
  if (booking.status !== 'PENDING_PAYMENT') return <Page topSafeArea={false}>
    <Notice tone={booking.status === 'CONFIRMED' ? 'success' : 'warning'}>Booking status: {booking.status.replace(/_/g, ' ')}.</Notice>
    <AppButton title={booking.status === 'CONFIRMED' ? 'View test ticket' : 'Back to bookings'} onPress={() => booking.status === 'CONFIRMED' ? navigation.replace('Ticket', { bookingId: booking.id }) : navigation.navigate('MainTabs', { screen: 'Home' })} />
  </Page>;

  const options: { value: PaymentInput['method']; label: string }[] = [
    { value: 'WALLET', label: 'R-Wallet' },
    { value: 'DEMO_UPI', label: 'UPI' },
    { value: 'DEMO_CARD', label: 'Other Payment Methods' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: '#FFF8FC' }}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: '#0867F5' }}>
        <View style={{ backgroundColor: '#0867F5', paddingTop: 38, paddingBottom: 28, paddingHorizontal: 15 }}>
          <View style={{ height: 66, flexDirection: 'row', alignItems: 'center', gap: 20 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => navigation.canGoBack() ? navigation.goBack() : navigation.navigate('MainTabs', { screen: 'Home' })} style={{ width: 58, height: 58, borderWidth: 1, borderColor: 'rgba(255,255,255,0.75)', borderRadius: 30, alignItems: 'center', justifyContent: 'center' }}>
              <ArrowLeft size={25} color="white" />
            </Pressable>
            <Text style={{ color: 'white', fontSize: 25, fontWeight: '700', letterSpacing: 0.2 }}>Make Payment</Text>
          </View>

          <View style={{ marginTop: 44, borderRadius: 16, backgroundColor: 'white', paddingHorizontal: 16, paddingVertical: 14 }}>
            <View style={{ minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={1} style={{ color: '#142C5D', fontSize: 18, fontWeight: '800', letterSpacing: 0.4 }}>
                  {booking.source.code} <Text style={{ color: '#A1A7AC' }}>→</Text>{booking.destination ? ` ${booking.destination.code}` : ' Platform'}
                </Text>
                {discountPaise > 0 ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 }}>
                  <View style={{ width: 22, height: 22, borderRadius: 12, backgroundColor: '#0867F5', alignItems: 'center', justifyContent: 'center' }}><Zap size={14} color="white" fill="white" /></View>
                  <Text style={{ color: '#3575B3', fontSize: 13, fontWeight: '600' }}>Discount Applied: 3%</Text>
                </View> : null}
              </View>
              <View style={{ alignItems: 'flex-end', justifyContent: 'center' }}>
                <Text style={{ color: '#142C5D', fontSize: 21, fontWeight: '800' }}>Pay {payableLabel}</Text>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: reviewVisible }} onPress={() => setReviewVisible((visible) => !visible)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 3 }}>
                  <Text style={{ color: '#40464D', fontSize: 14 }}>Review</Text><ChevronDown size={17} color="#263746" style={{ transform: [{ rotate: reviewVisible ? '180deg' : '0deg' }] }} />
                </Pressable>
              </View>
            </View>
            {reviewVisible ? <View nativeID="payment-review-details" style={{ borderTopWidth: 1, borderColor: '#E5E7EB', marginTop: 12, paddingTop: 10, gap: 4 }}>
              <Text style={{ color: '#46515C', fontSize: 13 }}>{booking.source.name}{booking.destination ? ` → ${booking.destination.name}` : ' · platform entry'}</Text>
              <Text style={{ color: '#68747A', fontSize: 12 }}>{formatDate(booking.journeyDate)} · {booking.passengers} passenger{booking.passengers === 1 ? '' : 's'} · {booking.classCode}</Text>
              <Text style={{ color: '#68747A', fontSize: 12 }}>{booking.type === 'UNRESERVED' ? `${booking.trainType ?? 'Unreserved'} · no individual train or seat selected` : 'Platform ticket'}</Text>
              <Text style={{ color: '#68747A', fontSize: 12 }}>Booking ref · {booking.bookingRef}</Text>
              {booking.holdExpiresAt ? <Text style={{ color: '#68747A', fontSize: 12 }}>Payment hold ends {formatDateTime(booking.holdExpiresAt)}.</Text> : null}
            </View> : null}
          </View>
        </View>
      </SafeAreaView>

      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 15, paddingTop: 30, paddingBottom: 34 }}>
        <View accessibilityRole="radiogroup" accessibilityLabel="Payment method" style={{ borderWidth: 1, borderColor: '#CFC8D0', borderRadius: 30, overflow: 'hidden', backgroundColor: '#FFF8FC' }}>
          {options.map(({ value, label }, index) => {
            const selected = method === value;
            return <React.Fragment key={value}>
              <Pressable accessibilityRole="radio" accessibilityLabel={value === 'WALLET' ? 'R-Wallet, balance ₹23.00' : label} accessibilityState={{ selected }} onPress={() => selectMethod(value)} style={{ minHeight: 96, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 17, gap: 20, backgroundColor: selected ? '#EDF8FB' : 'transparent' }}>
                {value === 'WALLET' ? <View style={{ width: 43, height: 43, borderRadius: 22, backgroundColor: '#1250B6', alignItems: 'center', justifyContent: 'center' }}><TrainFront size={25} color="white" strokeWidth={2.4} /></View>
                  : value === 'DEMO_UPI' ? <View style={{ width: 43, alignItems: 'center', justifyContent: 'center' }}><ArrowUpRight size={27} color="#D58B00" strokeWidth={3} /></View>
                    : <View style={{ width: 43, alignItems: 'center', justifyContent: 'center' }}><CreditCard size={28} color="#72777D" strokeWidth={1.8} /></View>}
                <View style={{ flex: 1, justifyContent: 'center' }}>
                  <Text style={{ color: '#4B4F54', fontSize: 18, fontWeight: value === 'WALLET' ? '500' : '600' }}>{label}</Text>
                  {value === 'WALLET' ? <Text style={{ color: '#0B7959', fontSize: 25, fontWeight: '900', marginTop: 2 }}>₹ 23.00</Text> : null}
                </View>
                <ChevronRight size={25} color="#1F2933" strokeWidth={2} />
              </Pressable>
              {index < options.length - 1 ? <View style={{ height: 1, borderBottomWidth: 1, borderStyle: 'dashed', borderColor: '#BEB8C0', marginHorizontal: 1 }} /> : null}
            </React.Fragment>;
          })}
        </View>

        {method ? <Pressable accessibilityRole="button" onPress={continuePayment} disabled={working} style={{ height: 74, borderRadius: 40, backgroundColor: '#0867F5', alignItems: 'center', justifyContent: 'center', marginHorizontal: 8, marginTop: 44, opacity: working ? 0.65 : 1 }}>
          <Text style={{ color: 'white', fontSize: 19, fontWeight: '500' }}>{working ? 'Processing sandbox payment…' : `Pay Using ${options.find((option) => option.value === method)?.label}`}</Text>
        </Pressable> : null}

        {method === 'WALLET' && walletPaise < booking.totalPaise ? <View style={{ marginTop: 16 }}><Notice tone="warning">This demo wallet may not have enough credits. The sandbox will validate its balance before confirming.</Notice></View> : null}
        {error ? <View style={{ marginTop: 18 }}><Notice tone="error">{error}. No real money was moved — this is a sandbox. Select a method to retry.</Notice></View> : null}
        <View style={{ marginTop: 26, paddingHorizontal: 10 }}>
          <Text style={{ color: '#63707B', fontSize: 12, lineHeight: 18, textAlign: 'center' }}>Prototype checkout only. No real payment is processed. Never enter real payment details.</Text>
        </View>
      </ScrollView>
      <SafeAreaView edges={['bottom', 'left', 'right']} style={{ backgroundColor: '#FFF8FC' }} />

      <Modal visible={instrumentSheet !== null} transparent animationType="slide" onRequestClose={() => setInstrumentSheet(null)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close payment details" onPress={() => setInstrumentSheet(null)} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.42)' }} />
          <View accessibilityViewIsModal style={{ maxHeight: '86%', borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: 'white', paddingTop: 12, paddingHorizontal: 20, paddingBottom: 24 }}>
            <View style={{ alignSelf: 'center', width: 42, height: 5, borderRadius: 3, backgroundColor: '#D8D8D8', marginBottom: 16 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <Text style={{ color: '#142C5D', fontSize: 18, fontWeight: '900' }}>{instrumentSheet === 'upi' ? 'Sandbox UPI' : 'Sandbox card'}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close payment details" onPress={() => setInstrumentSheet(null)} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' }}><X size={19} color="#334155" /></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 8 }}>
              <Notice tone="warning">Test details only. Never enter a real UPI ID or card number. No real payment will be processed.</Notice>
              {instrumentSheet === 'upi' ? <>
                <Field label="UPI ID (sandbox)" value={upiId} onChangeText={(value) => setUpiId(value.trim())} autoCapitalize="none" keyboardType="email-address" placeholder="success@demoupi" />
                <Muted>Use success@demoupi to approve or fail@demoupi to simulate a decline.</Muted>
              </> : <>
                <Field label="Card number (test)" value={cardNumber} onChangeText={(value) => setCardNumber(value.replace(/[^\d ]/g, '').slice(0, 19))} keyboardType="number-pad" placeholder="4111 1111 1111 1111" />
                <Muted>Only sandbox cards are accepted: 4111 1111 1111 1111 approves; 4000 0000 0000 0002 declines.</Muted>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Field style={{ flex: 1 }} label="Expiry (MM/YY)" value={expiry} onChangeText={(value) => { const digits = value.replace(/\D/g, '').slice(0, 4); setExpiry(digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits); }} placeholder="12/30" maxLength={5} keyboardType="number-pad" />
                  <Field style={{ flex: 1 }} label="CVV (test)" value={cvv} onChangeText={(value) => setCvv(value.replace(/\D/g, '').slice(0, 3))} keyboardType="number-pad" secureTextEntry placeholder="123" />
                </View>
                <Field label="Name (optional)" value={nameOnCard} onChangeText={setNameOnCard} autoCapitalize="words" placeholder="Test user" />
              </>}
              <View style={{ marginTop: 12 }}><AppButton title={`Confirm simulated payment · ${payableLabel}`} onPress={confirmInstrument} loading={working} disabled={!canPay} /></View>
              <AppButton title="Cancel" secondary onPress={() => setInstrumentSheet(null)} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function TicketDetailHeader({ subtitle, onBack }: { subtitle?: string; onBack: () => void }) {
  return <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: '#0867F5' }}>
    <View style={{ minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: '#0867F5' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back to My Bookings" onPress={onBack} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 24 }}>
        <ArrowLeft size={22} color="white" />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0, paddingHorizontal: 3 }}>
        <Text style={{ color: 'white', fontSize: 18, fontWeight: '700' }}>Booking Details</Text>
        {subtitle ? <Text numberOfLines={1} style={{ color: 'rgba(255,255,255,0.78)', fontSize: 12 }}>{subtitle}</Text> : null}
      </View>
    </View>
  </SafeAreaView>;
}

export function TicketScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'Ticket'>>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, refresh } = useAuth();
  const { submit, revision } = useOfflineSync();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [working, setWorking] = useState(false);
  const [info, setInfo] = useState('');
  const [offlineCached, setOfflineCached] = useState(false);
  const backToTickets = () => navigation.navigate('MainTabs', { screen: 'Tickets' });
  const phoneSuffix = user?.phone ? `Mobile: ${user.phone.length > 4 ? `••••••${user.phone.slice(-4)}` : user.phone}` : undefined;
  const headerSubtitle = phoneSuffix ?? booking?.bookingRef;

  useEffect(() => {
    let alive = true;
    void api<BookingDetailsResponse>(`/bookings/${route.params.bookingId}`)
      .then((response) => {
        if (alive) { setBooking(response.booking); setOfflineCached(false); }
        if (user) void writeCachedBookingResponse(user.id, `/bookings/${route.params.bookingId}`, response).catch(() => undefined);
      })
      .catch(async (reason) => {
        const cached = user ? await readCachedBookingResponse<BookingDetailsResponse>(user.id, `/bookings/${route.params.bookingId}`).catch(() => null) : null;
        if (alive && cached?.booking) { setBooking(cached.booking); setOfflineCached(true); setError(''); }
        else if (alive) setError(messageOf(reason));
      })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [route.params.bookingId, revision, user?.id]);

  const cancel = () => {
    if (!booking) return;
    Alert.alert('Request cancellation?', 'The server will decide whether this simulated booking is still cancellable. It will not be marked cancelled or refunded until the server accepts the request.', [
      { text: 'Keep booking', style: 'cancel' },
      { text: 'Request cancellation', style: 'destructive', onPress: () => {
        setWorking(true); setError(''); setInfo('');
        void submit<{ booking: Booking; refundPaise: number }>('BOOKING_CANCEL', { bookingId: booking.id })
          .then(async (result) => {
            if (result.state === 'PENDING') {
              setInfo('Cancellation request saved as Pending sync. The ticket remains active until the server accepts it.');
              return;
            }
            setBooking(result.data.booking);
            await refresh();
            Alert.alert('Cancellation accepted', `Simulated wallet refund: ₹${(result.data.refundPaise / 100).toFixed(2)}. No money was returned.`);
          })
          .catch((reason) => setError(messageOf(reason)))
          .finally(() => setWorking(false));
      } },
    ]);
  };

  const shareTicket = () => {
    if (!booking) return;
    const routeLabel = booking.type === 'PLATFORM'
      ? `${booking.source.name} · Platform entry`
      : `${booking.source.name} (${booking.source.code}) → ${booking.destination?.name ?? '—'} (${booking.destination?.code ?? '—'})`;
    void Share.share({
      title: 'RailwayOne Pro demo ticket',
      message: `RAILWAYONE PRO · SIMULATED DEMO · NOT OFFICIAL\n${routeLabel}\nBooking reference: ${booking.bookingRef}\nFare: ₹${(booking.totalPaise / 100).toFixed(2)}\nDEMO TICKET — NOT VALID FOR ACTUAL RAILWAY TRAVEL`,
    }).catch(() => undefined);
  };

  const bookAgain = () => {
    if (!booking) return;
    navigation.navigate(booking.type === 'PLATFORM' ? 'Platform' : 'Unreserved');
  };

  if (busy) return <View style={{ flex: 1, backgroundColor: COLORS.canvas }}><StatusBar barStyle="light-content" /><TicketDetailHeader subtitle={headerSubtitle} onBack={backToTickets} /><Page topSafeArea={false}><Loading /></Page></View>;
  if (!booking) return <View style={{ flex: 1, backgroundColor: COLORS.canvas }}><StatusBar barStyle="light-content" /><TicketDetailHeader subtitle={headerSubtitle} onBack={backToTickets} /><Page topSafeArea={false}><Notice tone="error">{error || 'Ticket could not be loaded.'}</Notice><AppButton title="Back to tickets" secondary onPress={backToTickets} /></Page></View>;

  const firstName = user?.name.trim().split(/\s+/)[0] || 'traveller';
  return (
    <View style={{ flex: 1, backgroundColor: COLORS.canvas }}>
      <StatusBar barStyle="light-content" />
      <TicketDetailHeader subtitle={headerSubtitle} onBack={backToTickets} />
      <Page topSafeArea={false} refreshing={working}>
        {booking.status === 'CONFIRMED' ? <View style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, backgroundColor: 'white', borderWidth: 1, borderColor: '#E2E8F0' }}>
          <Text style={{ color: '#475569', fontSize: 12, lineHeight: 17 }}>{route.params.isNew ? 'Thank you, ' : 'Hello, '}<Text style={{ color: '#1E293B', fontWeight: '800' }}>{firstName}</Text>. {route.params.isNew ? 'Your simulated booking is confirmed.' : 'Here are your demo booking details.'}</Text>
        </View> : null}
        {offlineCached ? <Notice tone="warning">Offline copy · booking status may be stale. The server decides any cancellation request.</Notice> : null}
        {booking.status === 'PENDING_PAYMENT' ? <Notice tone="warning">This demo booking has not been paid. It is not a ticket; complete payment before the hold expires.</Notice> : null}
        <TicketCard booking={booking} />
        {error ? <Notice tone="error">{error}</Notice> : null}
        {info ? <Notice tone="warning">{info}</Notice> : null}
        {booking.status === 'PENDING_PAYMENT' ? <AppButton title="Continue to test checkout" onPress={() => navigation.navigate('Checkout', { bookingId: booking.id })} /> : null}
        {booking.cancellable ? <AppButton title="Request cancellation (simulation)" danger onPress={cancel} /> : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><AppButton title="Share demo ticket" secondary onPress={shareTicket} /></View>
          <View style={{ flex: 1 }}><AppButton title="Book again" secondary onPress={bookAgain} /></View>
        </View>
      </Page>
    </View>
  );
}

function BookingCard({ booking, onPress, onCancel }: { booking: Booking; onPress: () => void; onCancel?: () => void }) {
  return (
    <Panel style={{ gap: 8 }}>
      <Pressable onPress={onPress} style={{ gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ color: COLORS.brandDark, fontWeight: '900' }}>{booking.bookingRef}</Text>
          <Text style={{ color: booking.status === 'CONFIRMED' ? COLORS.green : COLORS.amber, fontWeight: '800', fontSize: 11 }}>{booking.status.replace(/_/g, ' ')}</Text>
        </View>
        <Text style={{ fontWeight: '800', color: COLORS.ink }}>{booking.type === 'PLATFORM' ? `${booking.source.name} · Platform entry` : `${booking.source.code} → ${booking.destination?.code}`}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><Muted>{formatDate(booking.journeyDate)} · {booking.passengers} passenger{booking.passengers === 1 ? '' : 's'}</Muted><Money paise={booking.totalPaise} /></View>
        <Notice tone="error">TEST ONLY — NOT VALID FOR TRAVEL</Notice>
      </Pressable>
      {onCancel ? <AppButton title="Request cancellation" danger compact onPress={onCancel} /> : null}
    </Panel>
  );
}

function OfflineBookingCard({ item, onOpen }: { item: OfflineMutation; onOpen: () => void }) {
  const title = item.operation === 'BOOKING_PLATFORM'
    ? `Platform · ${String(item.payload.station ?? '')} · ${Number(item.payload.persons ?? 0)} visitor(s)`
    : `${String(item.payload.from ?? '')} → ${String(item.payload.to ?? '')} · ${String(item.payload.journeyDate ?? '')}`;
  const status = item.state === 'SYNCED' ? 'Synced · payment pending' : item.state === 'REJECTED' ? 'Rejected by server' : 'Pending sync';
  const message = item.state === 'SYNCED'
    ? 'The server created a pending-payment booking. This is not a confirmed ticket; complete payment online.'
    : item.state === 'REJECTED'
      ? item.lastError ?? 'The server did not accept this booking draft.'
      : 'This local draft is not a booking or travel ticket. The server must accept it before online payment is available.';
  return (
    <Panel>
      <Text style={{ color: COLORS.brandDark, fontWeight: '900' }}>{status}</Text>
      <Muted>{title}</Muted>
      {typeof item.localEstimatedTotalPaise === 'number' ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Muted>Saved fare estimate · not charged offline</Muted><Money paise={item.localEstimatedTotalPaise} /></View> : null}
      <Notice tone={item.state === 'REJECTED' ? 'error' : 'warning'}>{message}</Notice>
      {item.state === 'SYNCED' && item.serverBookingId ? <AppButton title="Open pending-payment booking" compact onPress={onOpen} /> : null}
    </Panel>
  );
}

type BookingFilter = 'upcoming' | 'completed' | 'cancelled' | 'all';

const BOOKING_FILTERS: { value: BookingFilter; label: string }[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'all', label: 'All' },
];

const RECENT_BOOKING_WINDOW_MS = 45 * 24 * 60 * 60 * 1000;

function isWithinRecentBookingWindow(booking: Booking, now: number) {
  const createdAt = Date.parse(booking.createdAt);
  return Number.isFinite(createdAt) && now - createdAt <= RECENT_BOOKING_WINDOW_MS;
}

function matchesBookingFilter(booking: Booking, filter: BookingFilter, now: number) {
  const active = booking.status === 'CONFIRMED' && (!booking.validUntil || Date.parse(booking.validUntil) > now);
  const completed = booking.status === 'CONFIRMED' && !!booking.validUntil && Date.parse(booking.validUntil) <= now;
  if (filter === 'upcoming') return active;
  if (filter === 'completed') return completed;
  if (filter === 'cancelled') return booking.status === 'CANCELLED';
  return true;
}

function ticketBookingDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'short', day: '2-digit', month: 'short', year: '2-digit' });
}

function shortStationName(value: string) {
  return value.replace(/\bJunction\b/gi, 'Jn.').toLocaleUpperCase();
}

function TicketBookingCard({ booking, onBookAgain, onViewDetails }: { booking: Booking; onBookAgain: () => void; onViewDetails: () => void }) {
  const journey = booking.type === 'UNRESERVED';
  const ref = booking.bookingRef.replace(/^DEMO-UTS-/, '');
  return (
    <View style={{ marginHorizontal: 4, marginBottom: 18 }}>
      <View style={{ borderWidth: 1.5, borderColor: '#489B70', borderRadius: 14, backgroundColor: '#FAFAFA' }}>
        <View style={{ minHeight: 144, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 13 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <View style={{ borderRadius: 10, backgroundColor: '#F0DFF5', paddingHorizontal: 11, paddingVertical: 7 }}>
              <Text style={{ color: '#A46BB1', fontSize: 13, fontWeight: '800' }}>{journey ? 'Unreserved' : 'Platform'}</Text>
            </View>
            <Text numberOfLines={1} style={{ flex: 1, textAlign: 'right', color: '#252A30', fontSize: 12, fontWeight: '700' }}>{journey ? 'UTS' : 'REF'}: {ref}</Text>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 14 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: '#A1A2A5', fontSize: 13 }}>Ticket Type</Text>
              <Text style={{ color: '#24292E', fontSize: 13, fontWeight: '800', letterSpacing: 1, marginTop: 2 }}>{journey ? 'JOURNEY' : 'PLATFORM'}</Text>
            </View>
            <View style={{ flex: 1, alignItems: 'flex-end' }}>
              <Text style={{ color: '#A1A2A5', fontSize: 13 }}>Booking Date</Text>
              <Text numberOfLines={1} style={{ color: '#24292E', fontSize: 13, fontWeight: '800', marginTop: 2 }}>{ticketBookingDate(booking.createdAt)}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginTop: 13 }}>
            <Text numberOfLines={1} style={{ flex: 1, color: '#15191E', fontSize: 13, fontWeight: '600' }}>{shortStationName(booking.source.name)}</Text>
            {journey ? <Text numberOfLines={1} style={{ color: '#A2A5A8', fontSize: 11 }}>— {booking.distanceKm ?? '—'} km —</Text> : <Text style={{ color: '#A2A5A8', fontSize: 10 }}>PLATFORM ENTRY</Text>}
            <Text numberOfLines={1} style={{ flex: 1, color: '#15191E', fontSize: 13, fontWeight: '600', textAlign: 'right' }}>{booking.destination ? shortStationName(booking.destination.name) : booking.source.code}</Text>
          </View>
        </View>
        <View style={{ height: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#A9CBB7' }} />
        <View style={{ height: 66, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }}>
          <Pressable accessibilityRole="button" onPress={onBookAgain} style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#2672BB', fontSize: 15, fontWeight: '700' }}>Book Again</Text>
          </Pressable>
          <View style={{ height: 28, borderLeftWidth: 1, borderColor: '#A4A4A4' }} />
          <Pressable accessibilityRole="button" onPress={onViewDetails} style={{ flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#2672BB', fontSize: 15, fontWeight: '700' }}>View Details</Text>
          </Pressable>
        </View>
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', top: 132, left: -9, width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: '#489B70', backgroundColor: 'white' }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: 132, right: -9, width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: '#489B70', backgroundColor: 'white' }} />
    </View>
  );
}

function BookingFilterBar({ filter, onChange }: { filter: BookingFilter; onChange: (filter: BookingFilter) => void }) {
  return (
    <View style={{ minHeight: 82, flexDirection: 'row', gap: 4, borderWidth: 1, borderColor: '#CBD4D8', borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: '#E2F6FC', paddingHorizontal: 6, paddingTop: 8, paddingBottom: 7 }}>
      {BOOKING_FILTERS.map(({ value, label }) => {
        const selected = filter === value;
        return <Pressable key={value} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={() => onChange(value)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: 13, backgroundColor: selected ? 'white' : 'transparent' }}>
          <Wallet size={24} color={selected ? '#D5A64B' : '#868B8F'} fill={selected ? '#F0C86E' : 'none'} />
          <Text style={{ color: selected ? '#B38949' : '#777D81', fontSize: 11, fontWeight: selected ? '700' : '500' }}>{label}</Text>
        </Pressable>;
      })}
    </View>
  );
}

export function TicketsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user } = useAuth();
  const { mutations, revision } = useOfflineSync();
  const [filter, setFilter] = useState<BookingFilter>('upcoming');
  const [oldestFirst, setOldestFirst] = useState(false);
  const [items, setItems] = useState<Booking[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = React.useCallback(async () => {
    setBusy(true);
    const path = '/bookings?scope=all&page=1&pageSize=100';
    try {
      const response = await api<{ bookings: Booking[]; meta: PageMeta }>(path);
      setItems(response.bookings.filter((booking) => isWithinRecentBookingWindow(booking, Date.now())));
      setMeta(response.meta);
      setError('');
      if (user) {
        await writeCachedBookingResponse(user.id, path, response).catch(() => undefined);
        await Promise.all(response.bookings.map((booking) => writeCachedBookingResponse(user.id, `/bookings/${booking.id}`, { booking }).catch(() => undefined)));
      }
    } catch (reason) {
      const cached = user ? await readCachedBookingResponse<{ bookings: Booking[]; meta: PageMeta }>(user.id, path).catch(() => null) : null;
      if (cached) {
        setItems(cached.bookings.filter((booking) => isWithinRecentBookingWindow(booking, Date.now())));
        setMeta(cached.meta);
        setError('');
      } else setError(messageOf(reason));
    } finally { setBusy(false); }
  }, [user?.id]);

  useFocusEffect(React.useCallback(() => { void load(); }, [load, revision]));

  const now = Date.now();
  const visibleBookings = items
    .filter((booking) => matchesBookingFilter(booking, filter, now))
    .sort((a, b) => (Date.parse(a.createdAt) - Date.parse(b.createdAt)) * (oldestFirst ? 1 : -1));
  const localBookings = user && filter === 'all'
    ? mutations.filter((item) => item.userId === user.id && (item.operation === 'BOOKING_UNRESERVED' || item.operation === 'BOOKING_PLATFORM'))
    : [];
  const filterLabel = BOOKING_FILTERS.find((item) => item.value === filter)?.label ?? 'All';
  const visibleCount = visibleBookings.length + localBookings.length;

  const openBooking = (booking: Booking) => navigation.navigate('Ticket', { bookingId: booking.id });
  const bookAgain = (booking: Booking) => navigation.navigate(booking.type === 'PLATFORM' ? 'Platform' : 'Unreserved');
  const pageBack = () => navigation.navigate('MainTabs', { screen: 'Home' });

  return (
    <View style={{ flex: 1, backgroundColor: 'white' }}>
      <StatusBar barStyle="light-content" />
      <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: '#0867F5' }}>
        <View style={{ minHeight: 116, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#0867F5', paddingHorizontal: 16, paddingVertical: 12 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={pageBack} style={{ width: 54, height: 54, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.85)', borderRadius: 28, alignItems: 'center', justifyContent: 'center' }}>
            <ArrowLeft size={24} color="white" />
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ color: 'white', fontSize: 21, fontWeight: '600' }}>My Bookings</Text>
            <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 14, lineHeight: 18, marginTop: 3 }}>Tickets from last 45 days are displayed</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={oldestFirst ? 'Sort newest first' : 'Sort oldest first'} onPress={() => setOldestFirst((value) => !value)} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <ArrowDownWideNarrow size={28} color="white" />
          </Pressable>
        </View>
      </SafeAreaView>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={busy} onRefresh={() => void load()} tintColor="#0867F5" />}
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 14, paddingTop: 6, paddingBottom: 18 }}
      >
        {busy || error || visibleBookings.length > 0 || localBookings.length > 0 ? <View style={{ minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 7 }}>
          <View style={{ width: 38 }} />
          <Text style={{ color: '#409B70', fontSize: 16, fontWeight: '800' }}>{filterLabel} ({visibleCount})</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Refresh bookings" onPress={() => void load()} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
            <RefreshCcw size={20} color="#8B8E91" />
          </Pressable>
        </View> : null}

        {error ? <Notice tone="error">{error}</Notice> : null}
        {busy && !items.length ? <Loading label="Loading bookings…" /> : null}
        {!busy && !error && !visibleBookings.length && !localBookings.length ? <View style={{ flex: 1, minHeight: 340, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}>
          <Ticket size={74} color="#D1D1D1" strokeWidth={3} />
          <Text style={{ color: '#B3B6B8', fontSize: 15, textAlign: 'center', marginTop: 18 }}>No Tickets Found. Swipe down to refresh.</Text>
        </View> : null}
        {localBookings.map((item) => <OfflineBookingCard key={item.id} item={item} onOpen={() => item.serverBookingId && navigation.navigate('Checkout', { bookingId: item.serverBookingId })} />)}
        {visibleBookings.map((booking) => <TicketBookingCard key={booking.id} booking={booking} onBookAgain={() => bookAgain(booking)} onViewDetails={() => openBooking(booking)} />)}
        {meta && meta.total > items.length && <Text style={{ color: COLORS.muted, fontSize: 12, textAlign: 'center' }}>Showing recent bookings from the last 45 days.</Text>}
      </ScrollView>

      <SafeAreaView edges={['bottom', 'left', 'right']} style={{ backgroundColor: '#E2F6FC' }}>
        <BookingFilterBar filter={filter} onChange={setFilter} />
      </SafeAreaView>
    </View>
  );
}

export function HistoryScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [status, setStatus] = useState<'' | Booking['status']>('');
  const [type, setType] = useState<'' | Booking['type']>('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<Booking[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const load = async () => {
    setBusy(true);
    const params = new URLSearchParams({ page: String(page), pageSize: '10' });
    if (status) params.set('status', status);
    if (type) params.set('type', type);
    try { const response = await api<{ bookings: Booking[]; meta: PageMeta }>(`/bookings?${params.toString()}`); setItems(response.bookings); setMeta(response.meta); setError(''); }
    catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  };
  useFocusEffect(React.useCallback(() => { void load(); }, [status, type, page]));
  const filters = useMemo(() => [
    { value: '', label: 'All' }, { value: 'CONFIRMED', label: 'Confirmed' }, { value: 'CANCELLED', label: 'Cancelled' }, { value: 'PENDING_PAYMENT', label: 'Pending' }, { value: 'EXPIRED', label: 'Expired' },
  ] as const, []);
  return <Page topSafeArea={false} refreshing={busy}>
    <Text style={{ color: COLORS.ink, fontSize: 23, fontWeight: '900' }}>Booking history</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {filters.map((filter) => <Pressable key={filter.value} onPress={() => { setStatus(filter.value); setPage(1); }} style={{ paddingHorizontal: 13, paddingVertical: 9, backgroundColor: status === filter.value ? COLORS.brand : 'white', borderRadius: 20 }}><Text style={{ color: status === filter.value ? 'white' : COLORS.ink, fontWeight: '700', fontSize: 12 }}>{filter.label}</Text></Pressable>)}
    </ScrollView>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {([['', 'All types'], ['UNRESERVED', 'Journey'], ['PLATFORM', 'Platform']] as const).map(([value, label]) => <Pressable key={value} onPress={() => { setType(value); setPage(1); }} style={{ paddingHorizontal: 13, paddingVertical: 9, backgroundColor: type === value ? COLORS.brand : 'white', borderRadius: 20 }}><Text style={{ color: type === value ? 'white' : COLORS.ink, fontWeight: '700', fontSize: 12 }}>{label}</Text></Pressable>)}
    </ScrollView>
    {error ? <Notice tone="error">{error}</Notice> : null}
    {items.map((booking) => <BookingCard key={booking.id} booking={booking} onPress={() => navigation.navigate('Ticket', { bookingId: booking.id })} />)}
    {!busy && !items.length ? <Panel><Muted>No bookings match these filters.</Muted></Panel> : null}
    {meta && meta.totalPages > 1 ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}><AppButton title="Previous" compact secondary disabled={page <= 1} onPress={() => setPage((value) => Math.max(1, value - 1))} /><Muted>Page {meta.page} of {meta.totalPages}</Muted><AppButton title="Next" compact secondary disabled={page >= meta.totalPages} onPress={() => setPage((value) => Math.min(meta.totalPages, value + 1))} /></View> : null}
  </Page>;
}

interface PnrStatus {
  pnr: string;
  train: { number: string; name: string; type: string };
  from: { code: string; name: string };
  to: { code: string; name: string };
  boardingPoint: { code: string; name: string };
  journeyDate: string;
  departure: string;
  arrival: string;
  classCode: string;
  className: string;
  quota: string;
  chartPrepared: boolean;
  farePerPassengerRupees: number;
  passengers: { serial: number; bookingStatus: string; currentStatus: string }[];
}

export function PnrScreen() {
  const [pnr, setPnr] = useState('');
  const [samples, setSamples] = useState<string[]>([]);
  const [result, setResult] = useState<PnrStatus | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { void api<{ samples: string[] }>('/pnr/samples').then((response) => setSamples(response.samples)).catch(() => undefined); }, []);
  const search = async (value = pnr) => {
    const clean = value.replace(/\D/g, '').slice(0, 10);
    if (clean.length !== 10) { setError('Enter a 10-digit PNR.'); return; }
    setPnr(clean); setBusy(true); setError(''); setResult(null);
    try { const response = await api<{ status: PnrStatus; notice: string }>(`/pnr/${clean}`); setResult(response.status); setNotice(response.notice); }
    catch (reason) { setError(messageOf(reason)); }
    finally { setBusy(false); }
  };
  return <Page topSafeArea={false} refreshing={busy}>
    <Text style={{ color: COLORS.ink, fontSize: 23, fontWeight: '900' }}>PNR status</Text>
    <Notice tone="warning">PNR lookup is generated from simulated data. It is not connected to railway reservation systems.</Notice>
    <Panel>
      <Field label="10-digit PNR" value={pnr} onChangeText={(value) => setPnr(value.replace(/\D/g, '').slice(0, 10))} keyboardType="number-pad" maxLength={10} placeholder="Enter PNR" />
      <AppButton title="Check test status" onPress={() => void search()} disabled={pnr.length !== 10} loading={busy} />
      {samples.length ? <>
        <Muted>Try a sample:</Muted>
        <View style={{ gap: 8 }}>{samples.map((sample) => <AppButton key={sample} title={sample} secondary compact onPress={() => void search(sample)} />)}</View>
      </> : null}
    </Panel>
    {error ? <Notice tone="error">{error}</Notice> : null}
    {result ? <Panel>
      <SectionTitle>Simulated PNR {result.pnr}</SectionTitle>
      <Text style={{ color: COLORS.ink, fontWeight: '800' }}>{result.train.number} · {result.train.name}</Text>
      <Text style={{ color: COLORS.brandDark, fontSize: 19, fontWeight: '900' }}>{result.from.code}  →  {result.to.code}</Text>
      <Muted>{formatDate(result.journeyDate)} · {result.departure} – {result.arrival} · {result.classCode} · quota {result.quota}</Muted>
      <Muted>Boarding: {result.boardingPoint.name} · ₹{result.farePerPassengerRupees} per passenger</Muted>
      <Notice tone={result.chartPrepared ? 'success' : 'info'}>{result.chartPrepared ? 'Chart prepared (simulated)' : 'Chart not prepared (simulated)'}</Notice>
      {result.passengers.map((passenger) => <View key={passenger.serial} style={{ borderTopWidth: 1, borderColor: COLORS.line, paddingTop: 8 }}><Text style={{ color: COLORS.ink, fontWeight: '800' }}>Passenger {passenger.serial}</Text><Muted>Booked: {passenger.bookingStatus} · Current: {passenger.currentStatus}</Muted></View>)}
      {notice ? <Muted>{notice}</Muted> : null}
    </Panel> : null}
  </Page>;
}

interface RunningStatus {
  train: { number: string; name: string; type: string };
  from: { code: string; name: string };
  to: { code: string; name: string };
  startDate: string;
  lastUpdated: string;
  status: 'NOT_STARTED' | 'RUNNING' | 'AT_STATION' | 'COMPLETED';
  text: string;
  progress: number;
  currentDelayMin: number;
  stops: Array<{
    code: string; name: string; distanceKm: number;
    scheduledArrival: { time: string; day: number } | null;
    scheduledDeparture: { time: string; day: number } | null;
    expectedArrival: { time: string; day: number } | null;
    expectedDeparture: { time: string; day: number } | null;
    delayMin: number; platform: number; state: 'DEPARTED' | 'CURRENT' | 'UPCOMING';
  }>;
}

export function RunningStatusScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'RunningStatus'>>();
  const [number, setNumber] = useState(route.params?.train ?? '');
  const [result, setResult] = useState<RunningStatus | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState(route.params?.from ?? '');
  const [to, setTo] = useState(route.params?.to ?? '');
  const [updated, setUpdated] = useState(0);

  const search = async (value = number) => {
    const clean = value.replace(/\D/g, '').slice(0, 5);
    if (clean.length !== 5) { setError('Train number must be 5 digits.'); return; }
    setNumber(clean); setBusy(true); setError('');
    const params = new URLSearchParams();
    if (from.trim()) params.set('from', from.trim().toUpperCase());
    if (to.trim()) params.set('to', to.trim().toUpperCase());
    const query = params.toString();
    const suffix = query ? `?${query}` : '';
    try { const response = await api<{ status: RunningStatus; notice: string }>(`/trains/${clean}/running-status${suffix}`); setResult(response.status); setNotice(response.notice); }
    catch (reason) { setError(messageOf(reason)); setResult(null); }
    finally { setBusy(false); setUpdated(Date.now()); }
  };
  useEffect(() => { if (route.params?.train) void search(route.params.train); }, [route.params?.train, route.params?.from, route.params?.to]);
  useEffect(() => {
    if (!result) return;
    const timer = setInterval(() => { void search(result.train.number); }, 60_000);
    return () => clearInterval(timer);
  }, [result?.train.number, from, to]);

  return <Page topSafeArea={false} refreshing={busy}>
    <Text style={{ color: COLORS.ink, fontSize: 23, fontWeight: '900' }}>Train running status</Text>
    <Notice tone="warning">Running data is simulated from a fictional timetable; no live tracking or GPS is used.</Notice>
    <Panel>
      <Field label="Train number" value={number} onChangeText={(value) => setNumber(value.replace(/\D/g, '').slice(0, 5))} keyboardType="number-pad" maxLength={5} placeholder="e.g. 12345" />
      <View style={{ flexDirection: 'row', gap: 10 }}><Field label="From code (optional)" value={from} onChangeText={setFrom} autoCapitalize="characters" maxLength={5} style={{ flex: 1 }} placeholder="BKG" /><Field label="To code (optional)" value={to} onChangeText={setTo} autoCapitalize="characters" maxLength={5} style={{ flex: 1 }} placeholder="DNR" /></View>
      <AppButton title="Check test status" onPress={() => void search()} disabled={number.length !== 5} loading={busy} />
      <Muted>Try sample train numbers: 12345 · 13021 · 12801 · 15273</Muted>
    </Panel>
    {error ? <Notice tone="error">{error}</Notice> : null}
    {result ? <Panel>
      <SectionTitle>{result.train.number} · {result.train.name}</SectionTitle>
      <Muted>{result.from.code} → {result.to.code} · started {formatDate(result.startDate)}</Muted>
      <Text style={{ color: COLORS.brandDark, fontSize: 18, fontWeight: '900' }}>{result.text}</Text>
      <View style={{ height: 8, backgroundColor: '#E2E8F0', borderRadius: 6, overflow: 'hidden' }}><View style={{ width: `${Math.max(0, Math.min(100, result.progress * 100))}%`, height: '100%', backgroundColor: COLORS.brand }} /></View>
      <Muted>{result.currentDelayMin > 0 ? `${result.currentDelayMin} minutes late` : 'On time (simulated)'} · updated {updated ? formatDateTime(new Date(updated).toISOString()) : formatDateTime(result.lastUpdated)}</Muted>
      {result.stops.map((stop, index) => <View key={`${stop.code}-${index}`} style={{ borderTopWidth: 1, borderColor: COLORS.line, paddingTop: 9, gap: 3 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><Text style={{ flex: 1, color: stop.state === 'CURRENT' ? COLORS.brandDark : COLORS.ink, fontWeight: '900' }}>{stop.name} ({stop.code})</Text><Text style={{ color: stop.state === 'CURRENT' ? COLORS.amber : COLORS.muted, fontSize: 11, fontWeight: '800' }}>{stop.state}</Text></View>
        <Muted>{stop.distanceKm} km · PF {stop.platform} · scheduled {stop.scheduledArrival?.time ?? 'Start'} / {stop.scheduledDeparture?.time ?? 'End'}</Muted>
        <Muted>Expected {stop.expectedArrival?.time ?? stop.expectedDeparture?.time ?? '—'}{stop.delayMin ? ` · ${stop.delayMin} min delay` : ' · on time'}</Muted>
      </View>)}
      <Muted>{notice}</Muted>
    </Panel> : null}
  </Page>;
}
