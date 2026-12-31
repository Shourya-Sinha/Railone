import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import type { Booking } from '../types';

const PREVIEW_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const TRAIN_TYPE_LABEL: Record<string, string> = {
  ORDINARY: 'ORDINARY',
  EXPRESS: 'MAIL/EXPRESS',
  SUPERFAST: 'SUPERFAST',
};

/** Stable, display-only ticket identifiers shared with the web preview. */
function demoPreviewNumbers(bookingId: string) {
  let seed = 0x811c9dc5;
  for (const char of bookingId) seed = Math.imul(seed ^ char.charCodeAt(0), 0x01000193) >>> 0;
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed; };
  const ticketNumber = `R${String(10_000 + (next() % 90_000))}`;
  const previewRef = `X${Array.from({ length: 9 }, () => PREVIEW_CODE_ALPHABET[next() % PREVIEW_CODE_ALPHABET.length]).join('')}`;
  return { ticketNumber, previewRef };
}

function istDateTime(value: string | Date, use24Hour = false) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: use24Hour ? '2-digit' : 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...(use24Hour ? { hourCycle: 'h23' as const } : { hour12: true }),
  });
}

function formatInr(paise: number) {
  return `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function statusLabel(status: Booking['status']) {
  if (status === 'CONFIRMED') return 'ACTIVE';
  if (status === 'PENDING_PAYMENT') return 'PAYMENT PENDING';
  return status;
}

function passengerSummary(booking: Booking, isPlatform: boolean) {
  if (isPlatform) return `${booking.adults} ${booking.adults === 1 ? 'Person' : 'People'}`;
  const adults = `${booking.adults} Adult${booking.adults === 1 ? '' : 's'}`;
  const children = booking.children === 0 ? '0 Child' : `${booking.children} Child${booking.children === 1 ? '' : 'ren'}`;
  return `${adults}, ${children}`;
}

function validityText(booking: Booking) {
  if (booking.status === 'CONFIRMED' && booking.validFrom && booking.validUntil) return `Valid from ${istDateTime(booking.validFrom)} until ${istDateTime(booking.validUntil)}`;
  if (booking.status === 'CONFIRMED' && booking.validUntil) return `Valid until ${istDateTime(booking.validUntil)}`;
  if (booking.status === 'CONFIRMED' && booking.validFrom) return `Valid from ${istDateTime(booking.validFrom)}`;
  if (booking.status === 'PENDING_PAYMENT' && booking.holdExpiresAt) return `Payment hold ends ${istDateTime(booking.holdExpiresAt)}`;
  if (booking.status === 'CANCELLED' && booking.cancelledAt) return `Cancelled ${istDateTime(booking.cancelledAt)}`;
  if (booking.status === 'EXPIRED' && booking.holdExpiresAt) return `Payment hold expired ${istDateTime(booking.holdExpiresAt)}`;
  if (booking.status === 'EXPIRED') return 'Payment window expired';
  return 'Validity timestamps unavailable';
}

function VerticalRail({ text, side }: { text: string; side: 'left' | 'right' }) {
  return <View style={{ width: 30, alignItems: 'center', justifyContent: 'center', borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.58)', ...(side === 'left' ? { borderRightWidth: 1 } : { borderLeftWidth: 1 }) }}>
    <Text numberOfLines={1} style={{ position: 'absolute', width: 194, textAlign: 'center', color: 'white', fontSize: 12, fontWeight: '800', letterSpacing: 1.4, transform: [{ rotate: side === 'left' ? '-90deg' : '90deg' }] }}>{text}</Text>
  </View>;
}

function PreviewTimer({ createdAt, ticketNumber }: { createdAt: string; ticketNumber: string }) {
  const [secondsLeft, setSecondsLeft] = useState(5 * 60);

  useEffect(() => {
    const deadline = Date.now() + 5 * 60 * 1000;
    const interval = setInterval(() => setSecondsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))), 1000);
    return () => clearInterval(interval);
  }, []);

  const clock = `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`;
  return <View accessible accessibilityLabel={`Demo ticket preview. ${secondsLeft ? 'Dynamic preview will close in' : 'Preview expired'}. ${clock}. Ticket booking date ${istDateTime(createdAt, true)}. Display only.`} style={{ minHeight: 230, flexDirection: 'row', overflow: 'hidden', backgroundColor: '#050505' }}>
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id="demo-ticket-dots" x="0" y="0" width="9" height="9" patternUnits="userSpaceOnUse">
            <Circle cx="0.65" cy="0.65" r="0.65" fill="white" fillOpacity="0.18" />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#demo-ticket-dots)" />
      </Svg>
    </View>
    <VerticalRail text="INDIAN RAILWAYS" side="left" />
    <View style={{ flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7, paddingVertical: 15 }}>
      <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 8, fontWeight: '700', letterSpacing: 1, textAlign: 'center' }}>RAILWAYONE PRO · SIMULATED DEMO · NOT OFFICIAL</Text>
      <Text style={{ color: 'white', fontSize: 12, fontWeight: '700', letterSpacing: 0.2, textAlign: 'center', marginTop: 4 }}>{secondsLeft ? 'Dynamic preview will close in' : 'Preview expired · booking unchanged'}</Text>
      <Text accessibilityLabel={`Preview ${secondsLeft ? 'time remaining' : 'expired'} ${clock}`} accessibilityLiveRegion="polite" style={{ color: secondsLeft ? '#EF4444' : '#CBD5E1', fontFamily: 'monospace', fontSize: 38, fontWeight: '900', lineHeight: 44, fontVariant: ['tabular-nums'] }}>{clock}</Text>
      <Text style={{ color: '#CBD5E1', fontSize: 10, fontWeight: '600', letterSpacing: 1, marginTop: 7 }}>TICKET BOOKING DATE &amp; TIME</Text>
      <Text style={{ color: '#FCD34D', fontSize: 17, fontWeight: '900', textAlign: 'center', marginTop: 2 }}>{istDateTime(createdAt, true)}</Text>
      <Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 9, fontWeight: '700', letterSpacing: 1, marginTop: 7 }}>DEMO TICKET NO.</Text>
      <Text style={{ color: 'white', fontFamily: 'monospace', fontSize: 15, fontWeight: '900', letterSpacing: 3 }}>{ticketNumber}</Text>
      <Text style={{ color: 'white', fontSize: 10, fontWeight: '900', letterSpacing: 0.8, marginTop: 3 }}>TICKET IS NON-TRANSFERABLE</Text>
      {secondsLeft === 0 ? <Text accessibilityRole="text" accessibilityLiveRegion="polite" style={{ color: '#FCD34D', fontSize: 9, fontWeight: '700', textAlign: 'center', marginTop: 6 }}>Preview expired — display only; your booking is unchanged.</Text> : null}
    </View>
    <VerticalRail text="भारतीय रेल" side="right" />
  </View>;
}

function StationValue({ station }: { station: Booking['source'] | NonNullable<Booking['destination']> }) {
  return <View style={{ minWidth: 0 }}>
    <Text numberOfLines={1} style={{ color: '#0F172A', fontSize: 12, fontWeight: '900', textTransform: 'uppercase' }}>{station.name}</Text>
    <Text style={{ color: '#64748B', fontSize: 10, fontWeight: '500', marginTop: 2 }}>{station.code}</Text>
  </View>;
}

function Detail({ label, children }: React.PropsWithChildren<{ label: string }>) {
  return <View style={{ flex: 1, minWidth: 0 }}>
    <Text style={{ color: '#64748B', fontSize: 9, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' }}>{label}</Text>
    <View style={{ marginTop: 2 }}>{children}</View>
  </View>;
}

function DetailPair({ left, right }: { left: React.ReactNode; right: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 16, marginBottom: 10 }}>
    <View style={{ flex: 1, minWidth: 0 }}>{left}</View>
    <View style={{ flex: 1, minWidth: 0 }}>{right}</View>
  </View>;
}

export function TicketCard({ booking }: { booking: Booking }) {
  const isPlatform = booking.type === 'PLATFORM';
  const { ticketNumber, previewRef } = demoPreviewNumbers(booking.id);
  const className = isPlatform ? 'PLATFORM' : booking.classCode === 'II' ? 'SECOND' : booking.classCode;
  const statusColor = booking.status === 'CONFIRMED'
    ? { backgroundColor: '#D1FAE5', color: '#047857', dot: '#065F46' }
    : booking.status === 'PENDING_PAYMENT'
      ? { backgroundColor: '#FEF3C7', color: '#92400E', dot: null }
      : { backgroundColor: '#E2E8F0', color: '#334155', dot: null };

  return <View accessible accessibilityLabel={`Demo ticket ${booking.bookingRef}`} style={{ alignSelf: 'center', width: '100%', maxWidth: 448, overflow: 'hidden', borderRadius: 20, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: 'white', elevation: 3 }}>
    <View style={{ height: 8, backgroundColor: '#38BDF8' }} />
    <PreviewTimer createdAt={booking.createdAt} ticketNumber={ticketNumber} />
    <View style={{ position: 'relative', backgroundColor: '#F2F5FA', paddingHorizontal: 12, paddingVertical: 12 }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, justifyContent: 'center', gap: 26, overflow: 'hidden' }}>
        {[0, 1].map((index) => <Text key={index} numberOfLines={1} style={{ color: 'rgba(220,38,38,0.045)', fontSize: 27, fontWeight: '900', letterSpacing: 4, transform: [{ rotate: '-25deg' }] }}>DEMO ONLY · DEMO ONLY</Text>)}
      </View>
      <View style={{ overflow: 'hidden', borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: 'white' }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderColor: '#E2E8F0', paddingHorizontal: 14, paddingVertical: 10 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ color: '#475569', fontSize: 10, fontWeight: '900', letterSpacing: 1, textTransform: 'uppercase' }}>{isPlatform ? 'Platform Ticket' : 'Journey Ticket'}</Text>
            <Text numberOfLines={1} style={{ color: '#172B59', fontFamily: 'monospace', fontSize: 15, fontWeight: '900', letterSpacing: 2, marginTop: 2 }}>{previewRef}</Text>
            <Text style={{ color: '#64748B', fontSize: 8, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', marginTop: 2 }}>Display-only demo number</Text>
            <Text style={{ color: '#64748B', fontSize: 8, fontWeight: '500', marginTop: 4 }}>Booking reference · {booking.bookingRef}</Text>
          </View>
          <View accessibilityLabel={`Booking status: ${booking.status}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 20, backgroundColor: statusColor.backgroundColor, paddingHorizontal: 9, paddingVertical: 5 }}>
            {statusColor.dot ? <View style={{ width: 6, height: 6, borderRadius: 4, backgroundColor: statusColor.dot }} /> : null}
            <Text style={{ color: statusColor.color, fontSize: 9, fontWeight: '900', letterSpacing: 0.7 }}>{statusLabel(booking.status)}</Text>
          </View>
        </View>
        <View style={{ paddingHorizontal: 14, paddingTop: 11, paddingBottom: 12 }}>
          <DetailPair
            left={<Detail label={isPlatform ? 'Station' : 'Source'}><StationValue station={booking.source} /></Detail>}
            right={<Detail label="Destination">{!isPlatform && booking.destination ? <StationValue station={booking.destination} /> : <Text style={{ color: '#94A3B8', fontSize: 12, fontWeight: '600' }}>—</Text>}</Detail>}
          />
          <DetailPair
            left={<Detail label="Distance (est.)">{booking.distanceKm != null ? <Text style={{ color: '#0F172A', fontSize: 12, fontWeight: '600' }}>~{booking.distanceKm} km</Text> : <Text style={{ color: '#0F172A', fontSize: 12, fontWeight: '600' }}>—</Text>}</Detail>}
            right={<Detail label="Passengers"><Text style={{ color: '#0F172A', fontSize: 12, fontWeight: '600' }}>{passengerSummary(booking, isPlatform)}</Text></Detail>}
          />
          <DetailPair
            left={<Detail label="Ticket type"><Text style={{ color: '#0F172A', fontSize: 12, fontWeight: '600' }}>{isPlatform ? 'PLATFORM' : 'JOURNEY'}</Text></Detail>}
            right={<Detail label="Train type"><Text style={{ color: '#0F172A', fontSize: 12, fontWeight: '600' }}>{TRAIN_TYPE_LABEL[booking.trainType ?? ''] ?? '—'}</Text></Detail>}
          />
          <DetailPair
            left={<Detail label="Class"><Text style={{ color: '#0F172A', fontSize: 12, fontWeight: '600' }}>{className}</Text></Detail>}
            right={<Detail label="Fare"><Text style={{ color: '#0F172A', fontSize: 12, fontWeight: '600' }}>{formatInr(booking.totalPaise)}</Text></Detail>}
          />
          <Text accessibilityLabel="Ticket validity" style={{ color: '#475569', fontSize: 9, fontWeight: '500', lineHeight: 14, textAlign: 'center', marginTop: -1 }}>{validityText(booking)}</Text>
          <Text style={{ color: '#B91C1C', fontSize: 9, fontWeight: '900', letterSpacing: 0.4, lineHeight: 13, textAlign: 'center', marginTop: 7 }}>DEMO TICKET - NOT VALID FOR ACTUAL RAILWAY TRAVEL</Text>
        </View>
      </View>
    </View>
    <View style={{ height: 8, backgroundColor: '#38BDF8' }} />
  </View>;
}
