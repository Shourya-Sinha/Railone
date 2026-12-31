import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import {
  Activity,
  Bell,
  ChevronRight,
  CircleHelp,
  CreditCard,
  FileSearch,
  History,
  LogOut,
  MapPin,
  Radio,
  Shield,
  Ticket,
  TrainFront,
  UserRound,
  Users,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../AuthContext';
import type { RootStackParamList } from '../types';
import { AppButton, COLORS, Muted, Notice, Page, Panel } from '../ui';

const MAIN_LINKS = [
  { title: 'Reserved train search', subtitle: 'Sample schedules, availability and fares', screen: 'Reserved' as const, Icon: TrainFront },
  { title: 'Platform entry', subtitle: 'Simulated two-hour visitor pass', screen: 'Platform' as const, Icon: MapPin },
  { title: 'PNR status', subtitle: 'Generated from sample reservation data', screen: 'Pnr' as const, Icon: FileSearch },
  { title: 'Train running status', subtitle: 'Fictional timetable; not live tracking', screen: 'RunningStatus' as const, Icon: Radio },
  { title: 'Booking history', subtitle: 'Filter journey and platform records', screen: 'History' as const, Icon: History },
  { title: 'Test wallet', subtitle: 'Non-monetary credits and transactions', screen: 'Wallet' as const, Icon: CreditCard },
  { title: 'Notifications', subtitle: 'Booking and account updates', screen: 'Notifications' as const, Icon: Bell },
  { title: 'Profile & settings', subtitle: 'Account details, preferences and password', screen: 'Profile' as const, Icon: UserRound },
  { title: 'Help & support', subtitle: 'Prototype FAQs and support form', screen: 'Help' as const, Icon: CircleHelp },
];

const ADMIN_LINKS = [
  { title: 'Overview', screen: 'AdminOverview' as const, Icon: Activity },
  { title: 'Users', screen: 'AdminUsers' as const, Icon: Users },
  { title: 'Bookings', screen: 'AdminBookings' as const, Icon: Ticket },
  { title: 'Transactions', screen: 'AdminTransactions' as const, Icon: CreditCard },
  { title: 'Stations', screen: 'AdminStations' as const, Icon: MapPin },
  { title: 'System health', screen: 'AdminHealth' as const, Icon: Shield },
  { title: 'Error & audit logs', screen: 'AdminLogs' as const, Icon: History },
];

export function MoreScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, logout } = useAuth();
  return <Page>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Image source={require('../../assets/train-icon.png')} style={{ width: 52, height: 52, borderRadius: 16 }} accessibilityLabel="RailwayOne Pro train icon" />
      <View style={{ flex: 1 }}><Text style={{ color: COLORS.ink, fontSize: 22, fontWeight: '900' }}>More</Text><Muted>{user?.name} · {user?.role === 'ADMIN' ? 'Administrator' : 'Prototype account'}</Muted></View>
    </View>
    <Notice tone="warning">Prototype features only. No real railway booking, PNR lookup, live train tracking, payment or customer support is provided.</Notice>
    <Panel style={{ gap: 2 }}>
      {MAIN_LINKS.map(({ title, subtitle, screen, Icon }) => <LinkRow key={screen} title={title} subtitle={subtitle} Icon={Icon} onPress={() => screen === 'Profile' ? navigation.navigate('MainTabs', { screen: 'Profile' }) : navigation.navigate(screen)} />)}
    </Panel>
    {user?.role === 'ADMIN' ? <Panel style={{ gap: 2 }}>
      <Text style={{ color: COLORS.brandDark, fontSize: 13, fontWeight: '900', marginBottom: 4 }}>ADMINISTRATION</Text>
      {ADMIN_LINKS.map(({ title, screen, Icon }) => <LinkRow key={screen} title={title} subtitle="Simulated prototype data" Icon={Icon} onPress={() => navigation.navigate(screen)} />)}
    </Panel> : null}
    <AppButton title="Sign out" secondary onPress={() => { void logout(); }} />
  </Page>;
}

function LinkRow({ title, subtitle, Icon, onPress }: { title: string; subtitle: string; Icon: React.ComponentType<{ size?: number; color?: string }>; onPress: () => void }) {
  return <Pressable onPress={onPress} style={{ minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 8 }}>
    <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' }}><Icon size={19} color={COLORS.brandDark} /></View>
    <View style={{ flex: 1 }}><Text style={{ color: COLORS.ink, fontSize: 13, fontWeight: '800' }}>{title}</Text><Text style={{ color: COLORS.muted, fontSize: 11 }}>{subtitle}</Text></View>
    <ChevronRight size={18} color={COLORS.muted} />
  </Pressable>;
}
