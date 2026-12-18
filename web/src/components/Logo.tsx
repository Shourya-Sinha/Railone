import clsx from 'clsx';

/** RailwayOne Pro's updated high-speed rail mark, shared with the app icons. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={clsx('shrink-0', className)} aria-hidden="true">
      <rect width="48" height="48" rx="12" fill="#086BFF" />
      <path d="M5.5 23.4 24.7 17.1l8.1-2.8c4.2-1.4 7.7.2 9.5 4l2.5 5.4c1.3 2.9.1 5.4-3.5 6.5l-9.1 2.7c-3.4 1-5.4.2-8-2.1l-3.1-2.8-15.6-1.6 11-2.1-10.9-1.1Z" fill="none" stroke="#fff" strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" />
      <path d="m6.7 22.8 16.9-4.4M6.4 26.2l18.4-1.1M7 29.2l13.3.7" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ light, className }: { light?: boolean; className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-2.5', className)}>
      <LogoMark className="size-9" />
      <span className="leading-none">
        <span className={clsx('block text-[17px] font-extrabold tracking-tight', light ? 'text-white' : 'text-brand-900')}>
          RailwayOne <span className="text-saffron-500">Pro</span>
        </span>
        <span className={clsx('mt-0.5 block text-[10px] font-semibold uppercase tracking-[0.14em]', light ? 'text-brand-200' : 'text-slate-500')}>Demo prototype</span>
      </span>
    </span>
  );
}
