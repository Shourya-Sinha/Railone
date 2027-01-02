import React, { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { Alert, Animated, Modal, Pressable, ScrollView, Share, Text, View, useWindowDimensions } from 'react-native';
import {
  BookOpen, Headset, Info, LogOut, Share2, Star, ThumbsUp, Ticket, Wallet,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../AuthContext';
import { useOfflineSync } from '../OfflineSyncContext';
import {
  getOfflineDemoWalletCreditTotalPaise, getOfflineWalletReservationPaise,
  readOfflineDemoWalletCredits,
} from '../offlineQueue';
import { WalletTopupScreen } from './WalletTopupScreen';
import type { RootStackParamList } from '../types';

const PURPLE = '#9284E8';
const LIGHT_PURPLE = '#F0EFFF';

type MenuAction = 'services' | 'faqs' | 'support' | 'reserved' | 'about' | 'rate' | 'share';
const MENU_ITEMS: { label: string; action: MenuAction; Icon: ComponentType<{ size?: number; color?: string; fill?: string; strokeWidth?: number }> }[] = [
  { label: 'Show/Hide Services', action: 'services', Icon: Ticket },
  { label: 'FAQs', action: 'faqs', Icon: BookOpen },
  { label: 'Help & Support', action: 'support', Icon: Headset },
  { label: 'Reserved Services - Counter', action: 'reserved', Icon: Star },
  { label: 'About', action: 'about', Icon: Info },
  { label: 'Rate Us', action: 'rate', Icon: ThumbsUp },
  { label: 'Share', action: 'share', Icon: Share2 },
];

type MoreScreenProps = {
  visible?: boolean;
  onClose?: () => void;
  onToggleServices?: () => void;
};

export function MoreScreen({ visible = false, onClose = () => undefined, onToggleServices }: MoreScreenProps) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, logout } = useAuth();
  const { mutations } = useOfflineSync();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [topupVisible, setTopupVisible] = useState(false);
  const [offlineDemoCreditsPaise, setOfflineDemoCreditsPaise] = useState(0);
  const panelWidth = Math.min(width * 0.78, 460);
  const slideX = useRef(new Animated.Value(panelWidth)).current;

  useEffect(() => {
    if (!visible) return;
    slideX.setValue(panelWidth);
    const animation = Animated.timing(slideX, { toValue: 0, duration: 230, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [panelWidth, slideX, visible]);

  const closeDrawer = (afterClose?: () => void) => {
    Animated.timing(slideX, { toValue: panelWidth, duration: 190, useNativeDriver: true }).start(({ finished }) => {
      if (!finished) return;
      onClose();
      afterClose?.();
    });
  };

  const handleAction = (action: MenuAction) => {
    if (action === 'services') {
      closeDrawer(onToggleServices);
      return;
    }
    if (action === 'faqs' || action === 'support') {
      closeDrawer(() => navigation.navigate('Help'));
      return;
    }
    if (action === 'reserved') {
      closeDrawer(() => navigation.navigate('Reserved'));
      return;
    }
    if (action === 'about') {
      Alert.alert('About RailwayOne Pro', 'An independent railway booking prototype. Schedules, fares, tickets, wallet credits and payments are simulated. This app is not affiliated with Indian Railways, CRIS, IRCTC or RailOne.');
      return;
    }
    if (action === 'rate') {
      Alert.alert('Rate Us', 'Thanks for trying the RailwayOne Pro prototype. App-store ratings are not enabled in this demo.');
      return;
    }
    void Share.share({ message: 'RailwayOne Pro is a railway booking prototype. All journeys, fares, tickets and payments are simulated.' }).catch(() => undefined);
  };

  const refreshOfflineDemoCredits = useCallback(async () => {
    if (!user?.id) { setOfflineDemoCreditsPaise(0); return; }
    const credits = await readOfflineDemoWalletCredits(user.id).catch(() => []);
    setOfflineDemoCreditsPaise(getOfflineDemoWalletCreditTotalPaise(credits));
  }, [user?.id]);
  useEffect(() => { void refreshOfflineDemoCredits(); }, [refreshOfflineDemoCredits]);

  const closeTopup = useCallback(() => {
    setTopupVisible(false);
    void refreshOfflineDemoCredits();
  }, [refreshOfflineDemoCredits]);
  const openWallet = () => setTopupVisible(true);
  const signOut = () => closeDrawer(() => { void logout(); });
  const serverBalancePaise = user?.walletBalancePaise ?? 0;
  const totalBalancePaise = serverBalancePaise + offlineDemoCreditsPaise;
  const reservedPaise = user ? getOfflineWalletReservationPaise(mutations, user.id, totalBalancePaise) : 0;
  const amountPaise = Math.max(0, totalBalancePaise - reservedPaise);
  const formattedWalletBalance = `₹ ${(amountPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <Modal transparent visible={visible} animationType="none" statusBarTranslucent onRequestClose={() => topupVisible ? closeTopup() : closeDrawer()}>
      <View style={{ flex: 1, justifyContent: 'flex-start', backgroundColor: 'transparent' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close menu" onPress={() => closeDrawer()} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.52)' }} />
        <Animated.View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: panelWidth, overflow: 'hidden', borderTopLeftRadius: 28, borderBottomLeftRadius: 28, backgroundColor: 'white', elevation: 22, zIndex: 10, transform: [{ translateX: slideX }] }}>
          <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1, paddingBottom: Math.max(insets.bottom, 12) + 12 }}>
            <View style={{ alignItems: 'center', backgroundColor: LIGHT_PURPLE, paddingTop: Math.max(insets.top, 24) + 42, paddingBottom: 22, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 }}>
              <View accessibilityElementsHidden style={{ width: 78, height: 78, borderRadius: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: '#43AED8' }}>
                <View style={{ width: 16, height: 16, borderRadius: 9, backgroundColor: '#D8C5EF' }} />
                <View style={{ width: 29, height: 13, borderRadius: 20, marginTop: 5, backgroundColor: '#D8C5EF' }} />
              </View>
              <Text numberOfLines={1} style={{ maxWidth: '94%', marginTop: 21, color: '#101116', fontSize: 18, fontWeight: '900', letterSpacing: 0.4 }}>{user?.name?.toLocaleUpperCase() ?? 'TRAVELLER'}</Text>
            </View>

            <Pressable accessibilityRole="button" accessibilityLabel={`R-Wallet balance ${formattedWalletBalance}. Add Money`} onPress={openWallet} style={{ minHeight: 73, flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 10, marginTop: 29, paddingHorizontal: 10, borderRadius: 40, backgroundColor: LIGHT_PURPLE }}>
              <View style={{ width: 39, height: 39, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#DCD8FF' }}><Wallet size={27} color={PURPLE} fill={PURPLE} strokeWidth={1.6} /></View>
              <View style={{ flex: 1, minWidth: 0 }}><Text style={{ color: '#66656F', fontSize: 13 }}>R-Wallet · available</Text><Text style={{ color: '#111116', fontSize: 18, fontWeight: '900', marginTop: 1 }}>{formattedWalletBalance}</Text>{offlineDemoCreditsPaise > 0 ? <Text style={{ color: '#66656F', fontSize: 10 }}>Includes device-only demo credits</Text> : null}</View>
              <View style={{ minWidth: 113, height: 46, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center', borderRadius: 25, backgroundColor: '#0867F5' }}><Text style={{ color: 'white', fontSize: 16, fontWeight: '600' }}>Add Money</Text></View>
            </Pressable>

            <View style={{ flexGrow: 1, paddingHorizontal: 15, paddingTop: 28 }}>
              <View style={{ gap: 0 }}>
                {MENU_ITEMS.map(({ label, action, Icon }) => <Pressable key={action} accessibilityRole="button" onPress={() => handleAction(action)} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 9 }}>
                  <Icon size={22} color={PURPLE} fill={PURPLE} strokeWidth={1.8} />
                  <Text numberOfLines={1} style={{ flex: 1, color: '#121217', fontSize: 15, fontWeight: '500' }}>{label}</Text>
                </Pressable>)}
              </View>

              <View style={{ height: 1, backgroundColor: '#D6D3E2', marginTop: 24 }} />
              <Pressable accessibilityRole="button" onPress={signOut} style={{ minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 12 }}>
                <LogOut size={23} color={PURPLE} fill={PURPLE} strokeWidth={1.8} />
                <Text style={{ color: '#121217', fontSize: 15, fontWeight: '500' }}>Log Out</Text>
              </Pressable>
              <Text style={{ color: '#A5A3AE', fontSize: 12, textAlign: 'center', letterSpacing: 0.4, marginTop: 4 }}>V-1.0.0</Text>
            </View>
          </ScrollView>
        </Animated.View>
        {topupVisible ? <WalletTopupScreen onClose={closeTopup} onWalletUpdated={() => void refreshOfflineDemoCredits()} /> : null}
      </View>
    </Modal>
  );
}
