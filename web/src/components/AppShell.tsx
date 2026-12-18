import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import clsx from 'clsx';
import {
  Bell, ChevronRight, CircleHelp, Clock3, Home, LayoutDashboard, LogOut, Menu, Search, Ticket, TrainFront, UserRound,
  Wallet, X,
} from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { Logo } from './Logo';
import { DemoStrip } from './DemoBanner';

const MOBILE_NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/tickets', label: 'My Bookings', icon: Ticket },
  { to: '/profile', label: 'You', icon: UserRound },
];

const SIDE_NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/unreserved', label: 'Unreserved ticket', icon: TrainFront },
  { to: '/reserved', label: 'Reserved search', icon: Search },
  { to: '/tickets', label: 'My tickets', icon: Ticket },
  { to: '/history', label: 'Booking history', icon: Clock3 },
  { to: '/wallet', label: 'Wallet', icon: Wallet },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/profile', label: 'Profile & settings', icon: UserRound },
  { to: '/help', label: 'Help & support', icon: CircleHelp },
];

const MENU_LINKS = [
  { to: '/unreserved', label: 'Unreserved ticket', icon: TrainFront, hint: 'Book a demo journey' },
  { to: '/reserved', label: 'Search trains', icon: Search, hint: 'Explore sample routes' },
  { to: '/platform', label: 'Platform ticket', icon: Ticket, hint: 'Create a visitor pass' },
  { to: '/pnr', label: 'PNR status', icon: Ticket, hint: 'Check simulated status' },
  { to: '/running-status', label: 'Running status', icon: TrainFront, hint: 'Follow a sample train' },
  { to: '/wallet', label: 'Demo wallet', icon: Wallet, hint: 'Balance and transactions' },
  { to: '/history', label: 'Booking history', icon: Clock3, hint: 'Past demo bookings' },
  { to: '/notifications', label: 'Notifications', icon: Bell, hint: 'Updates and alerts' },
  { to: '/help', label: 'Help & support', icon: CircleHelp, hint: 'FAQs and demo guide' },
];

export function AppShell() {
  const { user, unread, logout } = useAuth();
  const loc = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [loc.pathname]);

  return (
    <div className="min-h-dvh md:flex">
      {/* Desktop / tablet sidebar */}
      <aside className="no-print sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-brand-900 text-brand-100 md:flex lg:w-72">
        <div className="px-5 pb-4 pt-6">
          <Logo light />
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Main">
          {SIDE_NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => clsx('flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition', isActive ? 'bg-white/12 text-white' : 'text-brand-100/85 hover:bg-white/6 hover:text-white')}>
              {({ isActive }) => (
                <>
                  <Icon className={clsx('size-5', isActive && 'text-saffron-400')} aria-hidden />
                  <span className="flex-1">{label}</span>
                  {to === '/notifications' && unread > 0 && <span className="rounded-full bg-saffron-500 px-1.5 text-[11px] font-bold text-white">{unread}</span>}
                </>
              )}
            </NavLink>
          ))}
          {user?.role === 'ADMIN' && (
            <NavLink to="/admin" className="mt-3 flex h-11 items-center gap-3 rounded-xl border border-white/15 px-3 text-sm font-medium text-white hover:bg-white/6">
              <LayoutDashboard className="size-5 text-saffron-400" /> Admin dashboard
            </NavLink>
          )}
        </nav>
        <div className="m-3 rounded-xl bg-white/6 p-3">
          <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
          <p className="truncate text-xs text-brand-200">{user?.email}</p>
          <button onClick={() => void logout()} className="mt-2 flex h-9 items-center gap-2 text-xs font-semibold text-brand-200 hover:text-white">
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
        <p className="px-5 pb-4 text-[10px] leading-snug text-brand-300">Independent demo. Not affiliated with Indian Railways, CRIS, IRCTC or RailOne.</p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <DemoStrip className="no-print" />
        <main key={loc.pathname} className="mx-auto w-full max-w-3xl flex-1 px-4 pb-28 pt-0 animate-fade-up md:px-8 md:pb-12 md:pt-8 lg:max-w-4xl">
          <Outlet />
        </main>
      </div>

      {/* The blue four-action bar mirrors the compact, app-like mobile navigation in the references. */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-white/15 bg-[#0867f5] pb-safe text-white shadow-[0_-5px_22px_rgba(13,75,180,0.16)] md:hidden" aria-label="Primary">
        <ul className="mx-auto flex max-w-2xl">
          {MOBILE_NAV.map(({ to, label, icon: Icon, end }) => (
            <li key={to} className="flex-1">
              <NavLink to={to} end={end} className={({ isActive }) => clsx('relative flex h-[62px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition', isActive ? 'text-white' : 'text-white/65')}>
                {({ isActive }) => (
                  <>
                    <span className={clsx('flex size-8 items-center justify-center rounded-xl transition', isActive && 'bg-white/15')}>
                      <Icon className="size-[22px]" strokeWidth={isActive ? 2.5 : 2} aria-hidden />
                    </span>
                    <span>{label}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
          <li className="flex-1">
            <button type="button" aria-expanded={menuOpen} aria-controls="mobile-menu-sheet" onClick={() => setMenuOpen((open) => !open)} className={clsx('flex h-[62px] w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition', menuOpen ? 'text-white' : 'text-white/65')}>
              <span className={clsx('flex size-8 items-center justify-center rounded-xl transition', menuOpen && 'bg-white/15')}>
                {menuOpen ? <X className="size-[22px]" /> : <Menu className="size-[22px]" />}
              </span>
              Menu
            </button>
          </li>
        </ul>
      </nav>

      {menuOpen && (
        <div className="no-print fixed inset-0 z-40 md:hidden">
          <button type="button" className="absolute inset-0 bg-slate-950/35" aria-label="Close menu" onClick={() => setMenuOpen(false)} />
          <section id="mobile-menu-sheet" role="dialog" aria-modal="true" aria-labelledby="mobile-menu-title" className="absolute inset-x-3 bottom-[calc(66px+env(safe-area-inset-bottom))] max-h-[min(72dvh,620px)] overflow-y-auto rounded-3xl bg-white p-4 shadow-2xl ring-1 ring-slate-200">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 id="mobile-menu-title" className="text-lg font-extrabold text-slate-900">Explore RailwayOne Pro</h2>
                <p className="text-xs text-slate-500">Demo features and account tools</p>
              </div>
              <button type="button" onClick={() => setMenuOpen(false)} className="flex size-10 items-center justify-center rounded-full bg-slate-100 text-slate-600" aria-label="Close menu"><X className="size-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {MENU_LINKS.map(({ to, label, icon: Icon, hint }) => (
                <NavLink key={to} to={to} className="flex min-h-[76px] items-start gap-2.5 rounded-2xl bg-slate-50 p-3 transition hover:bg-brand-50">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 shadow-sm"><Icon className="size-[18px]" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-bold leading-tight text-slate-800">{label}</span>
                    <span className="mt-1 block text-[10px] leading-tight text-slate-500">{hint}</span>
                  </span>
                  <ChevronRight className="mt-1 size-3.5 shrink-0 text-slate-400" />
                </NavLink>
              ))}
            </div>
            {user?.role === 'ADMIN' && <NavLink to="/admin" className="mt-3 flex h-11 items-center gap-2 rounded-xl bg-brand-50 px-3 text-sm font-semibold text-brand-800"><LayoutDashboard className="size-4" /> Admin dashboard</NavLink>}
            <div className="mt-3 flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2.5">
              <span className="min-w-0"><span className="block truncate text-sm font-bold text-slate-800">{user?.name}</span><span className="block truncate text-[11px] text-slate-500">{user?.email}</span></span>
              <button type="button" onClick={() => void logout()} className="ml-3 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-red-600 hover:bg-red-50"><LogOut className="size-4" /> Sign out</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
