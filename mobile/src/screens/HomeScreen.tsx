import React, { useCallback, useState, type ComponentType } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  Bell,
  ChevronRight,
  HeartHandshake,
  History,
  Languages,
  MapPin,
  Radio,
  Search,
  Ticket,
  TrainFront,
  Utensils,
  Wallet,
} from 'lucide-react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../AuthContext';
import { api, messageOf } from '../api';
import type { Booking, RootStackParamList } from '../types';
import { COLORS, formatDate, Loading, Money, Muted, Notice, Page, Panel, SectionTitle, styles as uiStyles } from '../ui';

const ICON_SIZE = 22;
const PLANNERS = [
  {
    label: 'Reserved',
    image: require('../../assets/home/reserved-planner.jpg'),
    description: 'Passengers seated in a reserved train coach',
  },
  {
    label: 'Unreserved',
    image: require('../../assets/home/unreserved-planner.jpg'),
    description: 'Passengers travelling in an unreserved train coach',
  },
  {
    label: 'Platform',
    image: require('../../assets/home/platform-planner.jpg'),
    description: 'Passengers waiting beside a train at the station platform',
  },
] as const;

const KNOWLEDGE = [
  {
    title: 'From steam to today',
    body: 'Rail travel has changed dramatically. Explore sample routes and compare your journey options.',
    image: require('../../assets/home/knowledge-steam.jpg'),
    description: 'A historic steam train travelling over a stone bridge',
  },
  {
    title: 'A bridge above the clouds',
    body: 'Discover the stories behind remarkable railway engineering in our travel tips.',
    image: require('../../assets/home/knowledge-bridge.jpg'),
    description: 'A railway bridge in the mountains above the clouds',
  },
  {
    title: 'Make every stop count',
    body: 'Check a sample train’s running status before you explore its route.',
    image: require('../../assets/home/reserved-planner.jpg'),
    description: 'Passengers looking through a train window at the landscape',
  },
] as const;

type IconComponent = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
type Offering = {
  title: string;
  background: string;
  color: string;
  onPress: () => void;
  Icon?: IconComponent;
  mark?: string;
};

function greetingName(name?: string) {
  return name?.trim().toLocaleUpperCase() || 'TRAVELLER';
}

export function HomeScreen({ showServices = true }: { showServices?: boolean } = {}) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, unread, refresh } = useAuth();
  const [recent, setRecent] = useState<Booking[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    let alive = true;
    setBusy(true);
    void Promise.all([api<{ bookings: Booking[] }>('/bookings?page=1&pageSize=3'), refresh()])
      .then(([response]) => { if (alive) { setRecent(response.bookings); setError(''); } })
      .catch((reason) => { if (alive) setError(messageOf(reason)); })
      .finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [refresh]));

  const offerings: Offering[] = [
    { title: 'Search Trains', Icon: Search, background: '#FFF0F5', color: '#D982AE', onPress: () => navigation.navigate('Reserved') },
    { title: 'PNR Status', Icon: Ticket, background: '#E9FBEA', color: '#2D8A4D', onPress: () => navigation.navigate('Pnr') },
    { title: 'Coach Position', Icon: TrainFront, background: '#E5F7FB', color: '#3F6F9C', onPress: () => navigation.navigate('RunningStatus') },
    { title: 'Track Your Train', Icon: Radio, background: '#FFF6E5', color: '#D3A142', onPress: () => navigation.navigate('RunningStatus') },
    { title: 'Order Food', Icon: Utensils, background: '#E6E3FF', color: '#6667A2', onPress: () => navigation.navigate('Help') },
    { title: 'File Refund', Icon: History, background: '#ECECEE', color: '#3A3D43', onPress: () => navigation.navigate('History') },
    { title: 'Rail Madad', Icon: HeartHandshake, background: '#FFE7E9', color: '#E16F73', onPress: () => navigation.navigate('Help') },
    { title: 'Go To WAVES', mark: 'W', background: '#77758F', color: '#FFFFFF', onPress: () => navigation.navigate('Help') },
  ];

  const plannerActions = [
    { ...PLANNERS[0], onPress: () => navigation.navigate('Reserved') },
    { ...PLANNERS[1], onPress: () => navigation.navigate('Unreserved') },
    { ...PLANNERS[2], onPress: () => navigation.navigate('Platform') },
  ];

  return <Page>
    <View style={homeStyles.header}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open profile and language preferences"
        onPress={() => navigation.navigate('MainTabs', { screen: 'Profile' })}
        style={homeStyles.headerAction}
      >
        <Languages size={25} color={COLORS.brandDark} strokeWidth={2.2} />
      </Pressable>
      <View pointerEvents="none" style={homeStyles.brandCenter}>
        <RailOneWordmark />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Notifications${unread ? `, ${unread} unread` : ''}`}
        onPress={() => navigation.navigate('Notifications')}
        style={homeStyles.headerAction}
      >
        <Bell size={ICON_SIZE} color={COLORS.ink} />
        {unread > 0 ? <View style={homeStyles.notificationBadge}><Text style={homeStyles.notificationBadgeText}>{unread > 9 ? '9+' : unread}</Text></View> : null}
      </Pressable>
    </View>

    <View style={homeStyles.greetingWrap}>
      <Text style={homeStyles.greeting}>Hi, {greetingName(user?.name)}!</Text>
    </View>

    <View style={homeStyles.section}>
      <Text style={homeStyles.sectionTitle}>Journey Planner</Text>
      <View style={homeStyles.plannerRow}>
        {plannerActions.map((item) => (
          <Pressable
            key={item.label}
            accessibilityRole="button"
            accessibilityLabel={`${item.label} journey planner`}
            onPress={item.onPress}
            style={homeStyles.plannerTile}
          >
            <View style={homeStyles.plannerImageFrame}>
              <Image source={item.image} accessibilityLabel={item.description} resizeMode="cover" style={homeStyles.plannerImage} />
            </View>
            <Text style={homeStyles.plannerLabel}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>

    {showServices ? <View style={homeStyles.section}>
      <Text style={homeStyles.sectionTitle}>More Offerings</Text>
      <View style={homeStyles.offeringsGrid}>
        {offerings.map(({ title, Icon, mark, background, color, onPress }) => (
          <OfferingTile key={title} title={title} Icon={Icon} mark={mark} background={background} color={color} onPress={onPress} />
        ))}
      </View>
    </View> : null}

    <View style={homeStyles.section}>
      <Text style={homeStyles.sectionTitle}>Do You know?</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={homeStyles.knowledgeRow}>
        {KNOWLEDGE.map((item) => (
          <Pressable key={item.title} accessibilityRole="button" accessibilityLabel={item.title} onPress={() => navigation.navigate('Help')} style={homeStyles.knowledgeCard}>
            <Image source={item.image} accessibilityLabel={item.description} resizeMode="cover" style={homeStyles.knowledgeImage} />
            <View style={homeStyles.knowledgeCopy}>
              <Text style={homeStyles.knowledgeTitle}>{item.title}</Text>
              <Text style={homeStyles.knowledgeBody}>{item.body}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>

    <Notice tone="warning">Prototype only: schedules, fares, wallet credits and payments are simulated. Tickets are not valid for travel; this app is not affiliated with Indian Railways, CRIS, IRCTC or RailOne.</Notice>

    <Pressable onPress={() => navigation.navigate('Wallet')} style={homeStyles.walletCard} accessibilityRole="button" accessibilityLabel="Open test wallet">
      <View style={homeStyles.walletIcon}><Wallet color={COLORS.green} size={ICON_SIZE} /></View>
      <View style={{ flex: 1 }}><Text style={homeStyles.walletCaption}>TEST WALLET BALANCE</Text><Money paise={user?.walletBalancePaise ?? 0} large /></View>
      <ChevronRight color={COLORS.muted} size={20} />
    </Pressable>

    <View style={homeStyles.sectionHeaderRow}>
      <SectionTitle>Recent test bookings</SectionTitle>
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('MainTabs', { screen: 'Tickets' })}><Text style={homeStyles.actionText}>All tickets</Text></Pressable>
    </View>
    {busy ? <Loading label="Loading bookings" /> : error ? <Notice tone="error">{error}</Notice> : recent.length ? recent.map((booking) => (
      <Pressable key={booking.id} onPress={() => navigation.navigate('Ticket', { bookingId: booking.id })} style={homeStyles.bookingCard} accessibilityRole="button" accessibilityLabel={`Booking ${booking.bookingRef}`}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><Text style={homeStyles.bookingRef}>{booking.bookingRef}</Text><Text style={homeStyles.bookingStatus}>{booking.status.replace(/_/g, ' ')}</Text></View>
        <Text style={homeStyles.bookingRoute}>{booking.type === 'PLATFORM' ? `${booking.source.code} · platform entry` : `${booking.source.code} → ${booking.destination?.code}`}</Text>
        <Muted>{formatDate(booking.journeyDate)} · <Money paise={booking.totalPaise} /></Muted>
        <Text style={homeStyles.bookingDisclaimer}>TEST ONLY · NOT VALID FOR TRAVEL</Text>
      </Pressable>
    )) : <Panel><Muted>No bookings yet. Start with an unreserved journey or platform entry.</Muted></Panel>}

    <Panel>
      <SectionTitle>Quick links</SectionTitle>
      <View style={{ gap: 4 }}>
        <MenuRow title="My tickets" subtitle="Active and past test bookings" Icon={Ticket} onPress={() => navigation.navigate('MainTabs', { screen: 'Tickets' })} />
        <MenuRow title="Find a station" subtitle="Browse the sample station list" Icon={MapPin} onPress={() => navigation.navigate('Reserved')} />
        <MenuRow title="Search trains" subtitle="Schedules and availability are simulated" Icon={Search} onPress={() => navigation.navigate('Reserved')} />
      </View>
    </Panel>
  </Page>;
}

function RailOneWordmark() {
  return (
    <View accessible accessibilityLabel="RailOne" style={homeStyles.wordmark}>
      <Text style={homeStyles.wordmarkLight}>Ra</Text>
      <View style={homeStyles.wordmarkI}>
        <Text style={homeStyles.wordmarkLight}>ı</Text>
        <View style={homeStyles.wordmarkDot} />
      </View>
      <Text style={homeStyles.wordmarkLight}>l</Text>
      <Text style={homeStyles.wordmarkBold}>One</Text>
    </View>
  );
}

function OfferingTile({ title, Icon, mark, background, color, onPress }: {
  title: string;
  Icon?: IconComponent;
  mark?: string;
  background: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} style={homeStyles.offeringTile}>
      <View style={[homeStyles.offeringIcon, { backgroundColor: background }]}>
        {Icon ? <Icon size={29} color={color} strokeWidth={2.5} /> : <Text style={[homeStyles.offeringMark, { color }]}>{mark}</Text>}
      </View>
      <Text style={homeStyles.offeringLabel}>{title}</Text>
    </Pressable>
  );
}

function MenuRow({ title, subtitle, Icon, onPress }: { title: string; subtitle: string; Icon: typeof TrainFront; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" style={homeStyles.menuRow}>
    <Icon size={20} color={COLORS.brand} />
    <View style={{ flex: 1 }}><Text style={homeStyles.menuTitle}>{title}</Text><Text style={uiStyles.muted}>{subtitle}</Text></View>
    <ChevronRight size={18} color={COLORS.muted} />
  </Pressable>;
}

const homeStyles = StyleSheet.create({
  header: { height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerAction: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: COLORS.line, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  brandCenter: { position: 'absolute', left: 44, right: 44, alignItems: 'center' },
  wordmark: { height: 38, flexDirection: 'row', alignItems: 'center' },
  wordmarkLight: { color: '#202A34', fontSize: 30, lineHeight: 38, fontWeight: '300', letterSpacing: -1.2 },
  wordmarkBold: { color: '#202A34', fontSize: 30, lineHeight: 38, fontWeight: '800', letterSpacing: -1.4 },
  wordmarkI: { height: 38, minWidth: 8, position: 'relative', justifyContent: 'center' },
  wordmarkDot: { position: 'absolute', width: 4.5, height: 4.5, borderRadius: 3, backgroundColor: '#E56A50', top: 5, left: 2 },
  notificationBadge: { position: 'absolute', right: -2, top: -2, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 3, backgroundColor: '#DC2626', borderWidth: 1.5, borderColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  notificationBadgeText: { color: COLORS.white, fontSize: 9, fontWeight: '900', lineHeight: 12 },
  greetingWrap: { marginTop: 13, marginBottom: 3 },
  greeting: { color: '#354157', fontFamily: 'serif', fontStyle: 'italic', fontSize: 15, letterSpacing: 0.6 },
  section: { gap: 10 },
  sectionTitle: { color: '#182C5D', fontSize: 21, fontWeight: '900', letterSpacing: 0.1 },
  plannerRow: { flexDirection: 'row', gap: 12 },
  plannerTile: { flex: 1, minWidth: 0, alignItems: 'center' },
  plannerImageFrame: { width: '100%', aspectRatio: 1.2, borderRadius: 18, overflow: 'hidden', backgroundColor: '#EEF2F7', borderWidth: 1, borderColor: '#E4EAF2' },
  plannerImage: { width: '100%', height: '100%' },
  plannerLabel: { marginTop: 4, color: '#1B2540', fontFamily: 'serif', fontStyle: 'italic', fontSize: 15, lineHeight: 19 },
  offeringsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 18 },
  offeringTile: { width: '23%', alignItems: 'center', gap: 6 },
  offeringIcon: { width: 74, height: 74, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  offeringMark: { fontSize: 34, fontWeight: '900', fontStyle: 'italic', letterSpacing: -4, marginRight: 3 },
  offeringLabel: { minHeight: 35, maxWidth: 90, color: '#1B2540', fontSize: 12.5, lineHeight: 17, fontWeight: '500', textAlign: 'center' },
  knowledgeRow: { gap: 12, paddingRight: 16 },
  knowledgeCard: { width: 156, backgroundColor: COLORS.white, borderRadius: 17, overflow: 'hidden', borderWidth: 1, borderColor: '#E4EAF2' },
  knowledgeImage: { width: '100%', height: 125 },
  knowledgeCopy: { padding: 10, gap: 4 },
  knowledgeTitle: { color: COLORS.brandDark, fontSize: 13, lineHeight: 17, fontWeight: '800' },
  knowledgeBody: { color: COLORS.muted, fontSize: 10.5, lineHeight: 15 },
  walletCard: { backgroundColor: COLORS.white, borderRadius: 17, borderColor: '#E7EDF5', borderWidth: 1, padding: 15, flexDirection: 'row', alignItems: 'center', gap: 12 },
  walletIcon: { width: 44, height: 44, borderRadius: 14, backgroundColor: '#EAF8F2', alignItems: 'center', justifyContent: 'center' },
  walletCaption: { color: COLORS.muted, fontSize: 11, fontWeight: '700' },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  actionText: { color: COLORS.brand, fontSize: 12, fontWeight: '800' },
  bookingCard: { backgroundColor: COLORS.white, borderColor: COLORS.line, borderWidth: 1, borderRadius: 14, padding: 13, gap: 5 },
  bookingRef: { color: COLORS.brandDark, fontWeight: '900' },
  bookingStatus: { color: COLORS.amber, fontSize: 10, fontWeight: '900' },
  bookingRoute: { color: COLORS.ink, fontWeight: '800' },
  bookingDisclaimer: { color: COLORS.red, fontWeight: '900', fontSize: 10 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 10 },
  menuTitle: { color: COLORS.ink, fontWeight: '800' },
});
