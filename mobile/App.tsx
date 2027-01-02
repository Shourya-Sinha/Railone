import React, { useState } from 'react';
import { Pressable, StatusBar, Text, View } from 'react-native';
import { NavigationContainer, DefaultTheme, useFocusEffect } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Home, Menu, Ticket, UserRound } from 'lucide-react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/AuthContext';
import { OfflineSyncProvider, useOfflineSync } from './src/OfflineSyncContext';
import type { MainTabParamList, RootStackParamList } from './src/types';
import { AppButton, COLORS, Loading, Notice, Page } from './src/ui';
import { GuestPreviewScreen, LoginScreen, RegisterScreen, SignInScreen } from './src/screens/AuthScreens';
import { HomeScreen } from './src/screens/HomeScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { HelpScreen } from './src/screens/HelpScreen';
import { WalletScreen } from './src/screens/WalletScreen';
import { WalletTopupScreen } from './src/screens/WalletTopupScreen';
import { ReservedScreen } from './src/screens/ReservedScreen';
import { AdminBookingsScreen, AdminHealthScreen, AdminLogsScreen, AdminOverviewScreen, AdminStationsScreen, AdminTransactionsScreen, AdminUsersScreen } from './src/screens/AdminScreens';
import { CheckoutScreen, HistoryScreen, PnrScreen, PlatformScreen, RunningStatusScreen, TicketScreen, TicketsScreen, UnreservedJourneyScreen } from './src/screens/BookingScreens';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<MainTabParamList>();
const ServicesVisibilityContext = React.createContext(true);
const OfflineBannerHiddenContext = React.createContext(false);
const SetOfflineBannerHiddenContext = React.createContext<React.Dispatch<React.SetStateAction<boolean>> | null>(null);
const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: COLORS.canvas, card: COLORS.white, primary: COLORS.brand, text: COLORS.ink, border: COLORS.line },
};

function OfflineBannerVisibilityProvider({ children }: React.PropsWithChildren) {
  const [hidden, setHidden] = useState(false);
  return <OfflineBannerHiddenContext.Provider value={hidden}>
    <SetOfflineBannerHiddenContext.Provider value={setHidden}>{children}</SetOfflineBannerHiddenContext.Provider>
  </OfflineBannerHiddenContext.Provider>;
}

function UnreservedBookingRoute() {
  const setBannerHidden = React.useContext(SetOfflineBannerHiddenContext);
  useFocusEffect(React.useCallback(() => {
    setBannerHidden?.(true);
    return () => setBannerHidden?.(false);
  }, [setBannerHidden]));
  return <UnreservedJourneyScreen />;
}

function HomeTabScreen() {
  const showServices = React.useContext(ServicesVisibilityContext);
  return <HomeScreen showServices={showServices} />;
}

function TabNavigator() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [servicesVisible, setServicesVisible] = useState(true);

  return (
    <View style={{ flex: 1 }}>
      <ServicesVisibilityContext.Provider value={servicesVisible}>
        <Tabs.Navigator
          screenOptions={{
            headerShown: false,
            tabBarActiveTintColor: 'white',
            tabBarInactiveTintColor: 'rgba(255,255,255,0.72)',
            tabBarStyle: { height: 68, paddingTop: 5, paddingBottom: 6, backgroundColor: '#0867F5', borderTopColor: '#0867F5' },
            tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
          }}
        >
          <Tabs.Screen name="Home" component={HomeTabScreen} options={{ tabBarLabel: 'Home', tabBarIcon: ({ color, size }) => <Home color={color} size={size} /> }} />
          <Tabs.Screen name="Tickets" component={TicketsScreen} options={{ tabBarLabel: 'My Bookings', tabBarIcon: ({ color, size }) => <Ticket color={color} size={size} />, tabBarStyle: { display: 'none' } }} />
          <Tabs.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: 'You', tabBarIcon: ({ color, size }) => <UserRound color={color} size={size} /> }} />
          <Tabs.Screen
            name="More"
            component={MoreScreen}
            listeners={{ tabPress: (event) => { event.preventDefault(); setMenuOpen(true); } }}
            options={{ tabBarLabel: 'Menu', tabBarIcon: ({ color, size }) => <Menu color={color} size={size} /> }}
          />
        </Tabs.Navigator>
      </ServicesVisibilityContext.Provider>
      <MoreScreen visible={menuOpen} onClose={() => setMenuOpen(false)} onToggleServices={() => setServicesVisible((value) => !value)} />
    </View>
  );
}

function mutationLabel(operation: string, state: string) {
  if (operation === 'BOOKING_UNRESERVED' || operation === 'BOOKING_PLATFORM') {
    if (state === 'PENDING' || state === 'SYNCING') return 'Pending sync draft · not a ticket; payment is not available yet.';
    if (state === 'SYNCED') return 'Booking synced · payment is still pending online. This is not a ticket.';
    return 'Booking draft rejected by the server; no ticket was created.';
  }
  if (operation === 'BOOKING_CANCEL') {
    if (state === 'PENDING' || state === 'SYNCING') return 'Cancellation request pending sync. The ticket is not cancelled and no refund is complete yet.';
    if (state === 'SYNCED') return 'Cancellation accepted by the server.';
    return 'Cancellation request was not accepted. Cancellation and refund are not confirmed.';
  }
  if (state === 'PENDING' || state === 'SYNCING') return 'Profile change pending sync.';
  return state === 'SYNCED' ? 'Profile change synced.' : 'Profile change was not accepted by the server.';
}

function OfflineSyncBanner() {
  const hidden = React.useContext(OfflineBannerHiddenContext);
  const { user, onlineAuthenticated } = useAuth();
  const { online, syncing, mutations, syncNow, dismiss } = useOfflineSync();
  if (!user || hidden) return null;
  const current = mutations.filter((item) => item.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pending = current.filter((item) => item.state === 'PENDING' || item.state === 'SYNCING');
  const visible = current.filter((item) => item.state === 'REJECTED' || item.state === 'SYNCED').slice(0, 3);
  if (pending.length === 0 && visible.length === 0) return null;
  return (
    <View style={{ backgroundColor: COLORS.canvas, paddingHorizontal: 12, paddingTop: 8, gap: 6 }}>
      {pending.slice(0, 3).map((item) => <Notice key={item.id} tone="warning">{mutationLabel(item.operation, item.state)}{item.lastError ? ` ${item.lastError}` : ''}</Notice>)}
      {visible.map((item) => (
        <View key={item.id} style={{ gap: 4 }}>
          <Notice tone={item.state === 'SYNCED' ? 'success' : 'error'}>{mutationLabel(item.operation, item.state)}{item.lastError && item.state === 'REJECTED' ? ` ${item.lastError}` : ''}</Notice>
          <Pressable accessibilityRole="button" onPress={() => void dismiss(item.id)} style={{ alignSelf: 'flex-end', paddingHorizontal: 8, paddingVertical: 3 }}>
            <Text style={{ color: COLORS.brandDark, fontSize: 11, fontWeight: '800' }}>Dismiss</Text>
          </Pressable>
        </View>
      ))}
      {online && pending.length > 0 && onlineAuthenticated ? <AppButton title={syncing ? 'Syncing…' : 'Retry sync'} compact secondary onPress={() => void syncNow()} /> : null}
    </View>
  );
}

function RootNavigator() {
  const { user, loading } = useAuth();
  if (loading) return <Page><Loading label="Checking secure session…" /></Page>;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.canvas }}>
      <OfflineSyncBanner />
      <Stack.Navigator screenOptions={{
        headerShown: true,
        headerBackTitle: 'Back',
        headerTitle: '',
        headerTintColor: COLORS.brandDark,
        headerStyle: { backgroundColor: COLORS.canvas },
        headerTitleStyle: { color: COLORS.ink, fontSize: 16, fontWeight: '800' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: COLORS.canvas },
      }}>
      {!user ? <>
        <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
        <Stack.Screen name="SignIn" component={SignInScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Register" component={RegisterScreen} options={{ presentation: 'modal' }} />
        <Stack.Screen name="GuestPreview" component={GuestPreviewScreen} options={{ title: 'Guest preview' }} />
      </> : <>
        <Stack.Screen name="MainTabs" component={TabNavigator} options={{ headerShown: false }} />
        <Stack.Screen name="Unreserved" component={UnreservedBookingRoute} options={{ headerShown: false }} />
        <Stack.Screen name="Platform" component={PlatformScreen} />
        <Stack.Screen name="Reserved" component={ReservedScreen} />
        <Stack.Screen name="Checkout" component={CheckoutScreen} options={{ presentation: 'modal' }} />
        <Stack.Screen name="Ticket" component={TicketScreen} options={{ headerShown: false }} />
        <Stack.Screen name="History" component={HistoryScreen} />
        <Stack.Screen name="Pnr" component={PnrScreen} />
        <Stack.Screen name="RunningStatus" component={RunningStatusScreen} />
        <Stack.Screen name="Wallet" component={WalletScreen} />
        <Stack.Screen name="WalletTopup" component={WalletTopupScreen} options={{ headerShown: false, presentation: 'transparentModal', contentStyle: { backgroundColor: 'transparent' } }} />
        <Stack.Screen name="Profile" component={ProfileScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="Help" component={HelpScreen} />
        {user.role === 'ADMIN' ? <>
          <Stack.Screen name="AdminOverview" component={AdminOverviewScreen} />
          <Stack.Screen name="AdminUsers" component={AdminUsersScreen} />
          <Stack.Screen name="AdminBookings" component={AdminBookingsScreen} />
          <Stack.Screen name="AdminTransactions" component={AdminTransactionsScreen} />
          <Stack.Screen name="AdminStations" component={AdminStationsScreen} />
          <Stack.Screen name="AdminHealth" component={AdminHealthScreen} />
          <Stack.Screen name="AdminLogs" component={AdminLogsScreen} />
        </> : null}
      </>}
      </Stack.Navigator>
    </View>
  );
}

function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <OfflineSyncProvider>
          <StatusBar barStyle="dark-content" />
          <OfflineBannerVisibilityProvider>
            <NavigationContainer theme={navTheme}>
              <RootNavigator />
            </NavigationContainer>
          </OfflineBannerVisibilityProvider>
        </OfflineSyncProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

export default App;
