import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeft } from 'lucide-react';

type Appearance = 'default' | 'brand';

export function PageHeader({ title, subtitle, back = true, action, backTo, appearance = 'default' }: { title: string; subtitle?: string; back?: boolean; action?: ReactNode; backTo?: string; appearance?: Appearance }) {
  const nav = useNavigate();
  const brand = appearance === 'brand';
  return (
    <header className={clsx(
      'no-print sticky top-0 z-20 -mx-4 mb-4 flex items-center gap-1 px-2 py-2 backdrop-blur md:static md:mx-0 md:mb-6 md:p-0 md:backdrop-blur-none',
      brand
        ? 'border-b border-white/10 bg-brand-600 text-white shadow-sm md:rounded-2xl md:border-0 md:px-4 md:py-4'
        : 'border-b border-slate-200/70 bg-white/90 md:border-0 md:bg-transparent',
    )}>
      {back && (
        <button type="button" onClick={() => (backTo ? nav(backTo) : window.history.length > 1 ? nav(-1) : nav('/'))} className={clsx('flex size-11 items-center justify-center rounded-full transition md:-ml-2', brand ? 'text-white hover:bg-white/10' : 'text-slate-700 hover:bg-slate-100')} aria-label="Go back">
          <ArrowLeft className="size-5" />
        </button>
      )}
      <div className="min-w-0 flex-1 px-1">
        <h1 className={clsx('truncate text-lg font-bold tracking-tight md:text-2xl', brand ? 'text-white' : 'text-slate-900')}>{title}</h1>
        {subtitle && <p className={clsx('truncate text-xs md:text-sm', brand ? 'text-brand-100' : 'text-slate-500')}>{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
