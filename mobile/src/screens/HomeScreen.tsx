import React, { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Image, Pressable, Text, View } from 'react-native';
import { Bell, ChevronRight, CircleHelp, FileSearch, History, MapPin, Radio, Search, Ticket, TrainFront, Wallet } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../AuthContext';
import { api, messageOf } from '../api';
import type { Booking, RootStackParamList } from '../types';
import { AppButton, COLORS, formatDate, Loading, Money, Muted, Notice, Page, Panel, SectionTitle, styles } from '../ui';

const ICON_SIZE = 22;

export function HomeScreen() {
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

  return <Page>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Image source={require('../../assets/train-icon.png')} style={{ width: 44, height: 44, borderRadius: 13 }} accessibilityLabel="RailwayOne Pro train icon" />
      <View style={{ flex: 1 }}>
        <Text style={{ color: COLORS.brandDark, fontWeight: '900', fontSize: 16 }}>RailwayOne Pro</Text>
        <Text style={{ color: COLORS.muted, fontSize: 11 }}>Independent service prototype</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Notifications, ${unread} unread`} onPress={() => navigation.navigate('Notifications')} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: COLORS.line, backgroundColor: 'white' }}>
        <Bell size={ICON_SIZE} color={COLORS.ink} />{unread > 0 ? <View style={{ position: 'absolute', right: 7, top: 7, height: 8, width: 8, borderRadius: 4, backgroundColor: '#F08A24' }} /> : null}
      </Pressable>
    </View>

    <View style={{ marginTop: 12 }}>
      <Text style={{ color: COLORS.ink, fontWeight: '900', fontSize: 25 }}>Hello, {user?.name.trim().split(/\s+/)[0] || 'traveller'}</Text>
      <Muted>Plan a sample journey or explore prototype services.</Muted>
    </View>

    <Notice tone="warning">Prototype only: schedules, fares, wallet credits and payments are simulated. Tickets are not valid for travel; this app is not affiliated with Indian Railways, CRIS, IRCTC or RailOne.</Notice>

    <Panel style={{ backgroundColor: '#0A3E78', borderColor: '#0A3E78', padding: 18 }}>
      <Text style={{ color: 'white', fontSize: 19, fontWeight: '900' }}>What would you like to do?</Text>
      <Text style={{ color: '#CFE1FF', fontSize: 12 }}>All booking and payment actions remain test-only.</Text>
      <View style={{ gap: 9, marginTop: 4 }}>
        <AppButton title="Unreserved journey" onPress={() => navigation.navigate('MainTabs', { screen: 'Journey' })} />
        <AppButton title="Search reserved trains" secondary onPress={() => navigation.navigate('Reserved')} />
        <AppButton title="Platform entry pass" secondary onPress={() => navigation.navigate('Platform')} />
      </View>
    </Panel>

    <Panel>
      <SectionTitle>Explore services</SectionTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
        <QuickAction title="PNR status" Icon={FileSearch} onPress={() => navigation.navigate('Pnr')} />
        <QuickAction title="Train status" Icon={Radio} onPress={() => navigation.navigate('RunningStatus')} />
        <QuickAction title="Booking history" Icon={History} onPress={() => navigation.navigate('History')} />
        <QuickAction title="Help & support" Icon={CircleHelp} onPress={() => navigation.navigate('Help')} />
      </View>
    </Panel>

    <Pressable onPress={() => navigation.navigate('Wallet')} style={{ backgroundColor: 'white', borderRadius: 17, borderColor: '#E7EDF5', borderWidth: 1, padding: 15, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: '#EAF8F2', alignItems: 'center', justifyContent: 'center' }}><Wallet color={COLORS.green} size={ICON_SIZE} /></View>
      <View style={{ flex: 1 }}><Text style={{ color: COLORS.muted, fontSize: 11, fontWeight: '700' }}>TEST WALLET BALANCE</Text><Money paise={user?.walletBalancePaise ?? 0} large /></View>
      <ChevronRight color={COLORS.muted} size={20} />
    </Pressable>

    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <SectionTitle>Recent test bookings</SectionTitle>
      <Pressable onPress={() => navigation.navigate('MainTabs', { screen: 'Tickets' })}><Text style={{ color: COLORS.brand, fontSize: 12, fontWeight: '800' }}>All tickets</Text></Pressable>
    </View>
    {busy ? <Loading label="Loading bookings" /> : error ? <Notice tone="error">{error}</Notice> : recent.length ? recent.map((booking) => (
      <Pressable key={booking.id} onPress={() => navigation.navigate('Ticket', { bookingId: booking.id })} style={{ backgroundColor: 'white', borderColor: COLORS.line, borderWidth: 1, borderRadius: 14, padding: 13, gap: 5 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><Text style={{ color: COLORS.brandDark, fontWeight: '900' }}>{booking.bookingRef}</Text><Text style={{ color: COLORS.amber, fontSize: 10, fontWeight: '900' }}>{booking.status.replace(/_/g, ' ')}</Text></View>
        <Text style={{ color: COLORS.ink, fontWeight: '800' }}>{booking.type === 'PLATFORM' ? `${booking.source.code} · platform entry` : `${booking.source.code} → ${booking.destination?.code}`}</Text>
        <Muted>{formatDate(booking.journeyDate)} · <Money paise={booking.totalPaise} /></Muted>
        <Text style={{ color: COLORS.red, fontWeight: '900', fontSize: 10 }}>TEST ONLY · NOT VALID FOR TRAVEL</Text>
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

function QuickAction({ title, Icon, onPress }: { title: string; Icon: typeof TrainFront; onPress: () => void }) {
  return <Pressable onPress={onPress} style={{ width: '48%', minHeight: 75, borderRadius: 13, borderWidth: 1, borderColor: COLORS.line, backgroundColor: '#F8FAFC', alignItems: 'center', justifyContent: 'center', gap: 7, padding: 9 }}>
    <Icon size={ICON_SIZE} color={COLORS.brand} /><Text style={{ color: COLORS.ink, fontSize: 11, fontWeight: '800', textAlign: 'center' }}>{title}</Text>
  </Pressable>;
}

function MenuRow({ title, subtitle, Icon, onPress }: { title: string; subtitle: string; Icon: typeof TrainFront; onPress: () => void }) {
  return <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 10 }}>
    <Icon size={20} color={COLORS.brand} /><View style={{ flex: 1 }}><Text style={{ color: COLORS.ink, fontWeight: '800' }}>{title}</Text><Text style={styles.muted}>{subtitle}</Text></View><ChevronRight size={18} color={COLORS.muted} />
  </Pressable>;
}
