import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const COLORS = {
  brand: '#086BFF',
  brandDark: '#0A3E78',
  ink: '#152238',
  muted: '#64748B',
  line: '#DCE5F0',
  canvas: '#F4F7FB',
  white: '#FFFFFF',
  green: '#11845B',
  amber: '#9A5700',
  red: '#B42318',
};

const FULL_SAFE_EDGES = ['top', 'bottom', 'left', 'right'] as const;
const STACK_SAFE_EDGES = ['bottom', 'left', 'right'] as const;

export function Page({ children, refreshing = false, topSafeArea = true }: React.PropsWithChildren<{ refreshing?: boolean; topSafeArea?: boolean }>) {
  return (
    <SafeAreaView edges={topSafeArea ? FULL_SAFE_EDGES : STACK_SAFE_EDGES} style={styles.safe}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.pageContent}
        showsVerticalScrollIndicator={false}
        refreshControl={undefined}
      >
        {children}
      </ScrollView>
      {refreshing ? <View style={styles.busyOverlay}><ActivityIndicator color={COLORS.brand} /></View> : null}
    </SafeAreaView>
  );
}

export function Panel({ children, style }: React.PropsWithChildren<{ style?: ViewStyle }>) {
  return <View style={[styles.panel, style]}>{children}</View>;
}

export function AppButton({
  title,
  onPress,
  secondary = false,
  danger = false,
  disabled = false,
  loading = false,
  compact = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
}) {
  const backgroundColor = danger ? '#FFF1F0' : secondary ? COLORS.white : COLORS.brand;
  const color = danger ? COLORS.red : secondary ? COLORS.brandDark : COLORS.white;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        { backgroundColor, opacity: disabled ? 0.48 : pressed ? 0.82 : 1 },
        secondary && styles.secondaryButton,
      ]}
    >
      {loading ? <ActivityIndicator color={color} /> : <Text style={[styles.buttonText, { color }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label: string; style?: ViewStyle }) {
  return (
    <View style={[styles.fieldWrap, style]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor="#94A3B8"
        style={styles.input}
        autoCorrect={false}
        {...props}
      />
    </View>
  );
}

export function Notice({ children, tone = 'info' }: React.PropsWithChildren<{ tone?: 'info' | 'warning' | 'success' | 'error' }>) {
  const palette = {
    info: { bg: '#EAF3FF', fg: COLORS.brandDark, border: '#C6DDFB' },
    warning: { bg: '#FFF7E8', fg: COLORS.amber, border: '#F2D49B' },
    success: { bg: '#EAF8F2', fg: COLORS.green, border: '#BDE7D4' },
    error: { bg: '#FFF1F0', fg: COLORS.red, border: '#F5C5C1' },
  }[tone];
  return (
    <View style={[styles.notice, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <Text style={[styles.noticeText, { color: palette.fg }]}>{children}</Text>
    </View>
  );
}

export function SectionTitle({ children, action }: React.PropsWithChildren<{ action?: React.ReactNode }>) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle}>{children}</Text>
      {action}
    </View>
  );
}

export function Counter({ label, value, onChange, min = 0, max = 4 }: { label: string; value: number; onChange: (value: number) => void; min?: number; max?: number }) {
  return (
    <View style={styles.counterRow}>
      <Text style={styles.counterLabel}>{label}</Text>
      <View style={styles.counterControls}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Decrease ${label}`} disabled={value <= min} onPress={() => onChange(Math.max(min, value - 1))} style={[styles.counterButton, value <= min && styles.disabledButton]}><Text style={styles.counterSymbol}>−</Text></Pressable>
        <Text style={styles.counterValue}>{value}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`Increase ${label}`} disabled={value >= max} onPress={() => onChange(Math.min(max, value + 1))} style={[styles.counterButton, value >= max && styles.disabledButton]}><Text style={styles.counterSymbol}>+</Text></Pressable>
      </View>
    </View>
  );
}

export function Muted({ children, style }: React.PropsWithChildren<{ style?: ViewStyle }>) {
  return <Text style={[styles.muted, style]}>{children}</Text>;
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <View style={styles.loading}><ActivityIndicator color={COLORS.brand} /><Text style={styles.muted}>{label}</Text></View>;
}

export function Money({ paise, large = false }: { paise: number; large?: boolean }) {
  const rupees = paise / 100;
  const text = `₹${rupees.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  return <Text style={large ? styles.moneyLarge : styles.money}>{text}</Text>;
}

export function formatDate(date: string): string {
  const value = new Date(`${date.slice(0, 10)}T00:00:00`);
  return Number.isNaN(value.getTime()) ? date : value.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(date: string): string {
  const value = new Date(date);
  return Number.isNaN(value.getTime()) ? date : value.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.canvas },
  pageContent: { padding: 16, paddingBottom: 40, gap: 12 },
  panel: { backgroundColor: COLORS.white, borderRadius: 18, borderWidth: 1, borderColor: '#E7EDF5', padding: 16, gap: 10 },
  button: { minHeight: 48, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  buttonCompact: { minHeight: 38, paddingVertical: 8, paddingHorizontal: 12 },
  secondaryButton: { borderWidth: 1, borderColor: '#CCD8E8' },
  buttonText: { fontWeight: '800', fontSize: 14, textAlign: 'center' },
  fieldWrap: { gap: 6 },
  label: { color: COLORS.ink, fontWeight: '700', fontSize: 12 },
  input: { minHeight: 48, borderWidth: 1, borderColor: COLORS.line, borderRadius: 12, backgroundColor: COLORS.white, paddingHorizontal: 12, color: COLORS.ink, fontSize: 15 },
  notice: { borderWidth: 1, borderRadius: 14, padding: 12 },
  noticeText: { fontSize: 12, lineHeight: 18, fontWeight: '600' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 },
  sectionTitle: { color: COLORS.ink, fontWeight: '900', fontSize: 16 },
  counterRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  counterLabel: { color: COLORS.ink, fontWeight: '700', fontSize: 14 },
  counterControls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  counterButton: { width: 34, height: 34, borderRadius: 10, borderWidth: 1, borderColor: COLORS.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8FAFC' },
  disabledButton: { opacity: 0.4 },
  counterSymbol: { fontSize: 20, fontWeight: '700', color: COLORS.brandDark, lineHeight: 22 },
  counterValue: { minWidth: 18, textAlign: 'center', color: COLORS.ink, fontWeight: '800', fontSize: 16 },
  muted: { color: COLORS.muted, fontSize: 12, lineHeight: 18 },
  loading: { minHeight: 70, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  busyOverlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(244,247,251,0.72)' },
  money: { color: COLORS.ink, fontWeight: '800', fontSize: 15, fontVariant: ['tabular-nums'] },
  moneyLarge: { color: COLORS.brandDark, fontWeight: '900', fontSize: 23, fontVariant: ['tabular-nums'] },
});
