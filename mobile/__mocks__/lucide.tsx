import React from 'react';
import { Text } from 'react-native';

function Icon({ accessibilityLabel = 'icon' }: { accessibilityLabel?: string }) {
  return <Text accessibilityLabel={accessibilityLabel}>•</Text>;
}

export const Activity = Icon;
export const ArrowDownUp = Icon;
export const ArrowLeft = Icon;
export const ArrowRight = Icon;
export const ArrowUpRight = Icon;
export const Bell = Icon;
export const Fingerprint = Icon;
export const CalendarDays = Icon;
export const CheckCheck = Icon;
export const ChevronDown = Icon;
export const ChevronRight = Icon;
export const CircleDollarSign = Icon;
export const CircleHelp = Icon;
export const Clock = Icon;
export const CreditCard = Icon;
export const FileSearch = Icon;
export const History = Icon;
export const HeartHandshake = Icon;
export const Home = Icon;
export const Info = Icon;
export const Languages = Icon;
export const LogOut = Icon;
export const MapPin = Icon;
export const Menu = Icon;
export const Mic = Icon;
export const Radio = Icon;
export const Search = Icon;
export const ScanFace = Icon;
export const Shield = Icon;
export const Ticket = Icon;
export const TrainFront = Icon;
export const Utensils = Icon;
export const UserRound = Icon;
export const Users = Icon;
export const Wallet = Icon;
export const X = Icon;
export const Zap = Icon;
