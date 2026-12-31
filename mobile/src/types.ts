import type { NavigatorScreenParams } from '@react-navigation/native';

export type TrainType = 'ORDINARY' | 'EXPRESS' | 'SUPERFAST';
export type BookingStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'CANCELLED' | 'EXPIRED';
export type PaymentMethod = 'WALLET' | 'DEMO_UPI' | 'DEMO_CARD';
export type Role = 'USER' | 'ADMIN';

export interface User {
  id: string;
  email: string | null;
  name: string;
  phone: string | null;
  mpinEnabled?: boolean;
  passwordEnabled?: boolean;
  role: Role;
  walletBalancePaise: number;
  preferences: {
    language?: 'en' | 'hi';
    notifyBookings?: boolean;
    notifyOffers?: boolean;
    defaultTrainType?: TrainType;
    paperlessTicket?: boolean;
  };
  createdAt: string;
}

export interface Station {
  code: string;
  name: string;
  city: string;
  state?: string;
  zone?: string;
  isPopular?: boolean;
}

export interface FareLine {
  label: string;
  quantity: number;
  unitPaise: number;
  amountPaise: number;
}

export interface FareQuote {
  fareTableVersion: string;
  disclaimer: string;
  fareNote?: string;
  distanceKm?: number;
  trainType?: TrainType;
  classCode: string;
  baseAdultRupees?: number;
  surchargeRupees?: number;
  perAdultPaise: number;
  perChildPaise: number;
  adults: number;
  children: number;
  lines: FareLine[];
  paymentDiscountPercent?: number;
  paymentDiscountPaise?: number;
  totalPaise: number;
}

export interface Booking {
  id: string;
  bookingRef: string;
  type: 'UNRESERVED' | 'PLATFORM';
  status: BookingStatus;
  source: { code: string; name: string; city: string };
  destination: { code: string; name: string; city: string } | null;
  journeyDate: string;
  trainType: TrainType | null;
  trainNumber: string | null;
  trainName: string | null;
  classCode: string;
  adults: number;
  children: number;
  passengers: number;
  distanceKm: number | null;
  fare: FareQuote;
  totalPaise: number;
  fareTableVersion: string;
  paymentMethod: PaymentMethod | null;
  qrPayload: string | null;
  holdExpiresAt: string | null;
  validFrom: string | null;
  validUntil: string | null;
  validityRule: string;
  paidAt: string | null;
  cancelledAt: string | null;
  refundPaise: number | null;
  createdAt: string;
  cancellable: boolean;
  demoWarning: string;
}

export interface BookingPayment {
  txnRef: string;
  method: PaymentMethod;
  createdAt: string;
  instrument: string | null;
  vpa: string | null;
  last4: string | null;
}

export interface BookingDetailsResponse {
  booking: Booking;
  payment?: BookingPayment | null;
}

export interface PageMeta { page: number; pageSize: number; total: number; totalPages: number }

export interface MockTrain {
  number: string;
  name: string;
  type: TrainType;
  fromCode: string;
  toCode: string;
  departure: string;
  arrival: string;
  durationMin: number;
  dayOffset: number;
  runsOn: boolean[];
  stops: number;
  reservedClasses: string[];
  unreservedFarePaise?: number;
  classes?: Array<{
    code: string;
    label: string;
    fareRupees: number;
    availability: { status: 'AVAILABLE' | 'RAC' | 'WAITLIST' | 'REGRET'; count: number; label: string };
  }>;
}

export interface TrainSearch {
  mock: true;
  notice: string;
  from: Station;
  to: Station;
  date: string;
  distanceKm: number;
  via: { code: string; name: string }[];
  trains: MockTrain[];
}

export interface Transaction {
  id: string;
  txnRef: string;
  type: 'BOOKING_PAYMENT' | 'REFUND' | 'WALLET_TOPUP';
  status: 'SUCCESS' | 'FAILED';
  method: PaymentMethod;
  amountPaise: number;
  balanceAfterPaise: number | null;
  failureReason: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
  booking?: { id: string; bookingRef: string } | null;
}

export interface Notification {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

export interface SupportRequest {
  id: string;
  category: 'BOOKING' | 'PAYMENT' | 'REFUND' | 'ACCOUNT' | 'FEEDBACK' | 'OTHER';
  subject: string;
  message: string;
  status: string;
  createdAt: string;
}

export type PaymentInput =
  | { method: 'WALLET' }
  | { method: 'DEMO_UPI'; upiId: string }
  | { method: 'DEMO_CARD'; cardNumber: string; expiry: string; cvv: string; nameOnCard?: string };

export type MainTabParamList = {
  Home: undefined;
  Tickets: undefined;
  Profile: undefined;
  More: undefined;
};

export type RootStackParamList = {
  Login: undefined;
  SignIn: undefined;
  Register: undefined;
  GuestPreview: undefined;
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  Platform: undefined;
  Unreserved: undefined;
  Checkout: { bookingId: string };
  Ticket: { bookingId: string; isNew?: boolean };
  History: undefined;
  Reserved: { from?: string; to?: string; date?: string } | undefined;
  Pnr: undefined;
  RunningStatus: { train?: string; from?: string; to?: string } | undefined;
  Wallet: undefined;
  WalletTopup: undefined;
  Profile: undefined;
  Notifications: undefined;
  Help: undefined;
  AdminOverview: undefined;
  AdminUsers: undefined;
  AdminBookings: undefined;
  AdminTransactions: undefined;
  AdminStations: undefined;
  AdminHealth: undefined;
  AdminLogs: undefined;
};
