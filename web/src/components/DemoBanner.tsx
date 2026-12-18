import { ShieldAlert } from 'lucide-react';
import clsx from 'clsx';

export function DemoStrip({ className }: { className?: string }) {
  return (
    <div className={clsx('flex items-center justify-center gap-1.5 bg-saffron-50 px-3 py-1 text-center text-[11px] font-medium text-saffron-700', className)}>
      <ShieldAlert className="size-3.5 shrink-0" aria-hidden />
      <span>Demo prototype · mock data · not affiliated with Indian Railways</span>
    </div>
  );
}
