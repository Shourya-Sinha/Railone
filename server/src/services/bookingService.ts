import type { Booking, Prisma, Station, TrainType, Transaction } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { env } from '../config/env.js';
import { AppError, invalidJourney, notFound } from '../lib/errors.js';
import { demoBookingRef, demoTxnRef } from '../lib/ids.js';
import { endOfIstDay, fromDbDate, istDateString, toDbDate } from '../lib/time.js';
import { formatINR } from '../lib/money.js';
import { calculatePlatformFare, calculateRefund, calculateUnreservedFareForRoute } from '../domain/fare.js';
import { DEMO_FARE_TABLE } from '../domain/fareTable.js';
import { demoRailDistanceKm } from '../domain/geo.js';
import { validateUnreservedJourney } from '../domain/journey.js';
import { bookingPaymentAmounts, simulatePayment, UNRESERVED_DIGITAL_DISCOUNT_PERCENT, type PaymentInput } from '../domain/payment.js';
import { buildQrPayload, DEMO_WARNING } from '../domain/qr.js';
import { generateTrains } from '../domain/trains.js';
import { getStation } from './stationCache.js';
import { audit, notify } from './audit.js';
import { findIdempotentResponse, runIdempotently } from './idempotency.js';

export const PAYMENT_HOLD_MINUTES = 15;

type BookingWithStations = Booking & { source: Station; destination: Station | null };
const withStations = { source: true, destination: true } as const;

export function bookingDTO(b: BookingWithStations) {
  const today = istDateString();
  const journeyDate = fromDbDate(b.journeyDate);
  const cancellable =
    b.status === 'CONFIRMED' && b.type === 'UNRESERVED' && journeyDate >= today && (!b.validUntil || b.validUntil > new Date());
  return {
    id: b.id,
    bookingRef: b.bookingRef,
    type: b.type,
    status: b.status,
    source: { code: b.source.code, name: b.source.name, city: b.source.city },
    destination: b.destination ? { code: b.destination.code, name: b.destination.name, city: b.destination.city } : null,
    journeyDate,
    trainType: b.trainType,
    trainNumber: b.trainNumber,
    trainName: b.trainName,
    classCode: b.classCode,
    adults: b.adults,
    children: b.children,
    passengers: b.adults + b.children,
    distanceKm: b.distanceKm,
    fare: b.fareBreakdown,
    totalPaise: b.totalFarePaise,
    fareTableVersion: b.fareTableVersion,
    paymentMethod: b.paymentMethod,
    qrPayload: b.status === 'CONFIRMED' ? b.qrPayload : null,
    holdExpiresAt: b.holdExpiresAt,
    validFrom: b.validFrom,
    validUntil: b.validUntil,
    validityRule: b.type === 'PLATFORM'
      ? `Demo platform ticket: valid for ${DEMO_FARE_TABLE.platform.validityHours} hours from payment.`
      : 'Demo unreserved ticket: valid until the end of the journey date (Asia/Kolkata).',
    paidAt: b.paidAt,
    cancelledAt: b.cancelledAt,
    refundPaise: b.refundPaise,
    createdAt: b.createdAt,
    cancellable,
    demoWarning: DEMO_WARNING,
  };
}
export type BookingDTO = ReturnType<typeof bookingDTO>;

/** Only expose safe, persisted payment metadata needed by the ticket view. */
export function bookingPaymentDTO(payment: Pick<Transaction, 'txnRef' | 'method' | 'createdAt' | 'meta'> | null) {
  if (!payment) return null;
  const meta = payment.meta && typeof payment.meta === 'object' && !Array.isArray(payment.meta)
    ? payment.meta as Record<string, unknown>
    : {};
  return {
    txnRef: payment.txnRef,
    method: payment.method,
    createdAt: payment.createdAt,
    instrument: typeof meta.instrument === 'string' ? meta.instrument : null,
    vpa: typeof meta.vpa === 'string' ? meta.vpa : null,
    last4: typeof meta.last4 === 'string' ? meta.last4 : null,
  };
}
export type BookingPaymentDTO = NonNullable<ReturnType<typeof bookingPaymentDTO>>;

/** Mark stale unpaid bookings as EXPIRED (optionally only for one user). */
export async function expireStaleBookings(userId?: string) {
  const r = await prisma.booking.updateMany({
    where: { status: 'PENDING_PAYMENT', holdExpiresAt: { lt: new Date() }, ...(userId ? { userId } : {}) },
    data: { status: 'EXPIRED' },
  });
  return r.count;
}

async function uniqueRef(kind: 'UNRESERVED' | 'PLATFORM') {
  for (let i = 0; i < 5; i++) {
    const ref = demoBookingRef(kind);
    if (!(await prisma.booking.findUnique({ where: { bookingRef: ref }, select: { id: true } }))) return ref;
  }
  throw new AppError(500, 'INTERNAL_ERROR', 'Could not allocate a booking reference');
}

/** Resolve + validate an unreserved journey and compute the server-side fare. */
export async function quoteUnreserved(input: { from: string; to: string; journeyDate: string; trainType: TrainType; adults: number; children: number }) {
  const [source, destination] = await Promise.all([getStation(input.from), getStation(input.to)]);
  const issues = validateUnreservedJourney({
    source, destination, sourceCode: input.from, destinationCode: input.to,
    journeyDate: input.journeyDate, today: istDateString(), adults: input.adults, children: input.children,
  });
  if (issues.length) throw invalidJourney(issues[0]!.message, { fields: issues });
  const distanceKm = demoRailDistanceKm(source!, destination!);
  const quote = calculateUnreservedFareForRoute({
    fromCode: source!.code,
    toCode: destination!.code,
    distanceKm,
    trainType: input.trainType,
    adults: input.adults,
    children: input.children,
  });
  return { source: source!, destination: destination!, distanceKm, quote };
}

export async function createUnreservedBooking(
  userId: string,
  input: { from: string; to: string; journeyDate: string; trainType: TrainType; trainNumber?: string; adults: number; children: number },
  ip?: string,
  mutationKey?: string,
) {
  const replayed = await findIdempotentResponse<BookingDTO>(userId, mutationKey, 'BOOKING_UNRESERVED', input);
  if (replayed) return replayed;
  const { source, destination, distanceKm, quote } = await quoteUnreserved(input);

  let trainName: string | null = null;
  if (input.trainNumber) {
    const train = generateTrains(source, destination, distanceKm).find((t) => t.number === input.trainNumber);
    if (!train) throw invalidJourney('Selected train does not run on this demo route', { fields: [{ field: 'trainNumber', message: 'Unknown train for route' }] });
    if (train.type !== input.trainType) throw invalidJourney('Train type does not match the selected train');
    trainName = train.name;
  }

  return runIdempotently(userId, mutationKey, 'BOOKING_UNRESERVED', input, async (tx) => {
    const booking = await tx.booking.create({
      data: {
        bookingRef: await uniqueRef('UNRESERVED'),
        userId,
        type: 'UNRESERVED',
        sourceId: source.id,
        destinationId: destination.id,
        journeyDate: toDbDate(input.journeyDate),
        trainType: input.trainType,
        trainNumber: input.trainNumber ?? null,
        trainName,
        classCode: 'II',
        adults: input.adults,
        children: input.children,
        distanceKm,
        fareBreakdown: quote as unknown as Prisma.InputJsonValue,
        totalFarePaise: quote.totalPaise,
        fareTableVersion: quote.fareTableVersion,
        holdExpiresAt: new Date(Date.now() + PAYMENT_HOLD_MINUTES * 60_000),
      },
      include: withStations,
    });
    await audit('BOOKING_CREATED', 'Booking', { db: tx, entityId: booking.id, actorId: userId, ip, meta: { ref: booking.bookingRef, type: 'UNRESERVED', totalPaise: quote.totalPaise } });
    return bookingDTO(booking);
  });
}

export async function createPlatformBooking(userId: string, input: { station: string; persons: number }, ip?: string, mutationKey?: string) {
  const replayed = await findIdempotentResponse<BookingDTO>(userId, mutationKey, 'BOOKING_PLATFORM', input);
  if (replayed) return replayed;
  const station = await getStation(input.station);
  if (!station) throw invalidJourney(`Unknown station "${input.station}"`, { fields: [{ field: 'station', message: 'Select a valid station' }] });
  if (!station.isActive) throw invalidJourney(`${station.name} is not available for booking`);
  let quote;
  try {
    quote = calculatePlatformFare(input.persons);
  } catch (e) {
    throw invalidJourney((e as Error).message, { fields: [{ field: 'persons', message: (e as Error).message }] });
  }
  return runIdempotently(userId, mutationKey, 'BOOKING_PLATFORM', input, async (tx) => {
    const booking = await tx.booking.create({
      data: {
        bookingRef: await uniqueRef('PLATFORM'),
        userId,
        type: 'PLATFORM',
        sourceId: station.id,
        journeyDate: toDbDate(istDateString()),
        classCode: 'PF',
        adults: input.persons,
        children: 0,
        fareBreakdown: quote as unknown as Prisma.InputJsonValue,
        totalFarePaise: quote.totalPaise,
        fareTableVersion: quote.fareTableVersion,
        holdExpiresAt: new Date(Date.now() + PAYMENT_HOLD_MINUTES * 60_000),
      },
      include: withStations,
    });
    await audit('BOOKING_CREATED', 'Booking', { db: tx, entityId: booking.id, actorId: userId, ip, meta: { ref: booking.bookingRef, type: 'PLATFORM', totalPaise: quote.totalPaise } });
    return bookingDTO(booking);
  });
}

export async function getUserBooking(userId: string, id: string) {
  await expireStaleBookings(userId);
  const b = await prisma.booking.findFirst({ where: { id, userId }, include: withStations });
  if (!b) throw notFound('Booking');
  return b;
}

/** Simulated checkout. Wallet debits are atomic and guarded against double-spend. */
export async function payForBooking(userId: string, bookingId: string, payment: PaymentInput, ip?: string) {
  const booking = await getUserBooking(userId, bookingId);
  if (booking.status !== 'PENDING_PAYMENT') {
    throw new AppError(409, 'BOOKING_NOT_PAYABLE', booking.status === 'EXPIRED' ? 'The payment window for this booking has expired. Please book again.' : 'This booking has already been processed');
  }
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const { amountPaise, discountPaise } = bookingPaymentAmounts(booking.totalFarePaise, payment.method, booking.type === 'UNRESERVED');
  const result = simulatePayment(payment, amountPaise, user.walletBalancePaise);

  if (!result.ok) {
    if (result.code === 'INVALID_INSTRUMENT') {
      throw new AppError(400, 'VALIDATION_ERROR', result.reason, { fields: [{ field: 'payment', message: result.reason }] });
    }
    const txn = await prisma.transaction.create({
      data: {
        txnRef: demoTxnRef(), userId, bookingId: booking.id, type: 'BOOKING_PAYMENT', status: 'FAILED',
        method: payment.method, amountPaise, failureReason: result.reason,
      },
    });
    await audit('PAYMENT_FAILED', 'Transaction', { entityId: txn.id, actorId: userId, ip, meta: { bookingRef: booking.bookingRef, reason: result.code } });
    throw new AppError(402, result.code === 'INSUFFICIENT_BALANCE' ? 'INSUFFICIENT_BALANCE' : 'PAYMENT_FAILED', result.reason, { txnRef: txn.txnRef });
  }

  const now = new Date();
  const journeyDate = fromDbDate(booking.journeyDate);
  const validUntil =
    booking.type === 'PLATFORM' ? new Date(now.getTime() + DEMO_FARE_TABLE.platform.validityHours * 3600_000) : endOfIstDay(journeyDate);
  const qrPayload = buildQrPayload(
    {
      bookingRef: booking.bookingRef, type: booking.type, from: booking.source.code, to: booking.destination?.code,
      journeyDate, adults: booking.adults, children: booking.children, totalPaise: amountPaise,
    },
    env.SESSION_SECRET,
  );
  const fareBreakdown = discountPaise > 0 && booking.fareBreakdown && typeof booking.fareBreakdown === 'object' && !Array.isArray(booking.fareBreakdown)
    ? {
        ...(booking.fareBreakdown as Record<string, Prisma.JsonValue>),
        paymentDiscountPercent: UNRESERVED_DIGITAL_DISCOUNT_PERCENT,
        paymentDiscountPaise: discountPaise,
        totalPaise: amountPaise,
      } as Prisma.InputJsonObject
    : booking.fareBreakdown as Prisma.InputJsonValue;

  const txnRef = demoTxnRef();
  const successfulTransaction = await prisma.$transaction(async (tx) => {
    if (payment.method === 'WALLET') {
      const debit = await tx.user.updateMany({
        where: { id: userId, walletBalancePaise: { gte: amountPaise } },
        data: { walletBalancePaise: { decrement: amountPaise } },
      });
      if (debit.count === 0) throw new AppError(402, 'INSUFFICIENT_BALANCE', 'Insufficient demo wallet balance');
    }
    const confirm = await tx.booking.updateMany({
      where: { id: booking.id, status: 'PENDING_PAYMENT' },
      data: { status: 'CONFIRMED', paidAt: now, paymentMethod: payment.method, qrPayload, totalFarePaise: amountPaise, fareBreakdown, validFrom: now, validUntil, holdExpiresAt: null },
    });
    if (confirm.count === 0) throw new AppError(409, 'BOOKING_NOT_PAYABLE', 'This booking has already been processed');
    const fresh = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { walletBalancePaise: true } });
    const txn = await tx.transaction.create({
      data: {
        txnRef, userId, bookingId: booking.id, type: 'BOOKING_PAYMENT', status: 'SUCCESS', method: payment.method,
        amountPaise, balanceAfterPaise: payment.method === 'WALLET' ? fresh.walletBalancePaise : null,
        meta: { ...result.meta, ...(discountPaise > 0 ? { discountPercent: String(UNRESERVED_DIGITAL_DISCOUNT_PERCENT), discountPaise: String(discountPaise) } : {}) },
      },
    });
    await notify(tx, userId, {
      kind: 'BOOKING_CONFIRMED',
      title: booking.type === 'PLATFORM' ? 'Demo platform ticket ready' : 'Demo journey ticket ready',
      body: `${booking.bookingRef} · ${booking.source.code}${booking.destination ? ' → ' + booking.destination.code : ''} · ${formatINR(amountPaise)} (simulated). Not valid for travel.`,
      link: `/tickets/${booking.id}`,
    });
    await audit('PAYMENT_SUCCEEDED', 'Transaction', { db: tx, entityId: txn.id, actorId: userId, ip, meta: { bookingRef: booking.bookingRef, method: payment.method, amountPaise, discountPaise } });
    return txn;
  });

  const updated = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id }, include: withStations });
  return { booking: bookingDTO(updated), txnRef: successfulTransaction.txnRef, payment: bookingPaymentDTO(successfulTransaction) };
}

export async function cancelBooking(userId: string, bookingId: string, ip?: string, mutationKey?: string) {
  const replayed = await findIdempotentResponse<{ booking: BookingDTO; refundPaise: number; clerkagePaise: number }>(
    userId, mutationKey, 'BOOKING_CANCEL', { bookingId },
  );
  if (replayed) return replayed;
  await expireStaleBookings(userId);
  return runIdempotently(userId, mutationKey, 'BOOKING_CANCEL', { bookingId }, async (tx) => {
    const booking = await tx.booking.findFirst({ where: { id: bookingId, userId }, include: withStations });
    if (!booking) throw notFound('Booking');
    const dto = bookingDTO(booking);
    if (booking.type === 'PLATFORM') throw new AppError(409, 'BOOKING_NOT_CANCELLABLE', 'Platform tickets cannot be cancelled');
    if (!dto.cancellable) throw new AppError(409, 'BOOKING_NOT_CANCELLABLE', 'Only active, unused demo journey tickets can be cancelled');

    const { refundPaise, clerkagePaise } = calculateRefund(booking.totalFarePaise, booking.adults + booking.children);
    const now = new Date();
    const upd = await tx.booking.updateMany({
      where: { id: booking.id, userId, status: 'CONFIRMED' },
      data: { status: 'CANCELLED', cancelledAt: now, refundPaise },
    });
    if (upd.count === 0) throw new AppError(409, 'BOOKING_NOT_CANCELLABLE', 'Booking was already cancelled');
    const user = await tx.user.update({ where: { id: userId }, data: { walletBalancePaise: { increment: refundPaise } } });
    const txn = await tx.transaction.create({
      data: {
        txnRef: demoTxnRef(), userId, bookingId: booking.id, type: 'REFUND', status: 'SUCCESS', method: 'WALLET',
        amountPaise: refundPaise, balanceAfterPaise: user.walletBalancePaise, meta: { clerkagePaise },
      },
    });
    await notify(tx, userId, {
      kind: 'BOOKING_CANCELLED',
      title: 'Demo ticket cancelled',
      body: `${booking.bookingRef} cancelled. ${formatINR(refundPaise)} demo refund credited to your wallet (clerkage ${formatINR(clerkagePaise)}).`,
      link: `/tickets/${booking.id}`,
    });
    await audit('BOOKING_CANCELLED', 'Booking', { db: tx, entityId: booking.id, actorId: userId, ip, meta: { refundPaise, clerkagePaise, txnId: txn.id } });

    const updated = await tx.booking.findUniqueOrThrow({ where: { id: booking.id }, include: withStations });
    return { booking: bookingDTO(updated), refundPaise, clerkagePaise };
  });
}

export async function topUpWallet(userId: string, amountRupees: number, payment: PaymentInput, ip?: string) {
  const W = DEMO_FARE_TABLE.wallet;
  if (payment.method === 'WALLET') throw new AppError(400, 'VALIDATION_ERROR', 'Choose Demo UPI or Demo Card to add money');
  if (!Number.isInteger(amountRupees) || amountRupees < W.minTopUpRupees || amountRupees > W.maxTopUpRupees) {
    throw new AppError(400, 'VALIDATION_ERROR', `Top-up amount must be between ₹${W.minTopUpRupees} and ₹${W.maxTopUpRupees}`);
  }
  const amountPaise = amountRupees * 100;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (user.walletBalancePaise + amountPaise > W.maxBalanceRupees * 100) {
    throw new AppError(400, 'VALIDATION_ERROR', `Demo wallet balance cannot exceed ₹${W.maxBalanceRupees.toLocaleString('en-IN')}`);
  }
  const result = simulatePayment(payment, amountPaise, 0);
  if (!result.ok) {
    if (result.code === 'INVALID_INSTRUMENT') throw new AppError(400, 'VALIDATION_ERROR', result.reason, { fields: [{ field: 'payment', message: result.reason }] });
    const txn = await prisma.transaction.create({
      data: { txnRef: demoTxnRef(), userId, type: 'WALLET_TOPUP', status: 'FAILED', method: payment.method, amountPaise, failureReason: result.reason },
    });
    await audit('TOPUP_FAILED', 'Transaction', { entityId: txn.id, actorId: userId, ip, meta: { reason: result.code } });
    throw new AppError(402, 'PAYMENT_FAILED', result.reason, { txnRef: txn.txnRef });
  }
  return prisma.$transaction(async (tx) => {
    const u = await tx.user.update({ where: { id: userId }, data: { walletBalancePaise: { increment: amountPaise } } });
    const txn = await tx.transaction.create({
      data: {
        txnRef: demoTxnRef(), userId, type: 'WALLET_TOPUP', status: 'SUCCESS', method: payment.method,
        amountPaise, balanceAfterPaise: u.walletBalancePaise, meta: result.meta,
      },
    });
    await notify(tx, userId, { kind: 'WALLET', title: 'Demo wallet topped up', body: `${formatINR(amountPaise)} demo credits added. New balance ${formatINR(u.walletBalancePaise)}.`, link: '/wallet' });
    await audit('WALLET_TOPUP', 'Transaction', { db: tx, entityId: txn.id, actorId: userId, ip, meta: { amountPaise } });
    return { balancePaise: u.walletBalancePaise, txnRef: txn.txnRef };
  });
}
