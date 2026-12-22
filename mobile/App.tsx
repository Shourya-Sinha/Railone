import React from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { CalendarDays, Home, Menu, Ticket } from 'lucide-react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/AuthContext';
import type { MainTabParamList, RootStackParamList } from './src/types';
import { COLORS, Loading, Page } from './src/ui';
import { LoginScreen, RegisterScreen } from './src/screens/AuthScreens';
import { HomeScreen } from './src/screens/HomeScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { HelpScreen } from './src/screens/HelpScreen';
import { WalletScreen } from './src/screens/WalletScreen';
import { ReservedScreen } from './src/screens/ReservedScreen';
import { AdminBookingsScreen, AdminHealthScreen, AdminLogsScreen, AdminOverviewScreen, AdminStationsScreen, AdminTransactionsScreen, AdminUsersScreen } from './src/screens/AdminScreens';
import { CheckoutScreen, HistoryScreen, JourneyScreen, PnrScreen, PlatformScreen, RunningStatusScreen, TicketScreen, TicketsScreen } from './src/screens/BookingScreens';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<MainTabParamList>();
const navTheme = {
  ...DefaultTheme,
  colors: { ...DefaultTheme.colors, background: COLORS.canvas, card: COLORS.white, primary: COLORS.brand, text: COLORS.ink, border: COLORS.line },
};

function TabNavigator() {
  return (
    <Tabs.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.brand,
        tabBarInactiveTintColor: COLORS.muted,
        tabBarStyle: { height: 62, paddingTop: 5, paddingBottom: 6, backgroundColor: COLORS.white, borderTopColor: COLORS.line },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '800' },
      }}
    >
      <Tabs.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: 'Home', tabBarIcon: ({ color, size }) => <Home color={color} size={size} /> }} />
      <Tabs.Screen name="Journey" component={JourneyScreen} options={{ tabBarLabel: 'Journey', tabBarIcon: ({ color, size }) => <CalendarDays color={color} size={size} /> }} />
      <Tabs.Screen name="Tickets" component={TicketsScreen} options={{ tabBarLabel: 'Tickets', tabBarIcon: ({ color, size }) => <Ticket color={color} size={size} /> }} />
      <Tabs.Screen name="More" component={MoreScreen} options={{ tabBarLabel: 'More', tabBarIcon: ({ color, size }) => <Menu color={color} size={size} /> }} />
    </Tabs.Navigator>
  );
}

function RootNavigator() {
  const { user, loading } = useAuth();
  if (loading) return <Page><Loading label="Checking secure session…" /></Page>;

  return (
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
        <Stack.Screen name="Register" component={RegisterScreen} options={{ presentation: 'modal' }} />
      </> : <>
        <Stack.Screen name="MainTabs" component={TabNavigator} options={{ headerShown: false }} />
        <Stack.Screen name="Platform" component={PlatformScreen} />
        <Stack.Screen name="Reserved" component={ReservedScreen} />
        <Stack.Screen name="Checkout" component={CheckoutScreen} options={{ presentation: 'modal' }} />
        <Stack.Screen name="Ticket" component={TicketScreen} />
        <Stack.Screen name="History" component={HistoryScreen} />
        <Stack.Screen name="Pnr" component={PnrScreen} />
        <Stack.Screen name="RunningStatus" component={RunningStatusScreen} />
        <Stack.Screen name="Wallet" component={WalletScreen} />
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
  );
}

function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar barStyle="dark-content" />
        <NavigationContainer theme={navTheme}>
          <RootNavigator />
        </NavigationContainer>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

export default App;
