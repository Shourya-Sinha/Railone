import type { ReactNode } from 'react';
import { QrCode, TrainFront, Wallet } from 'lucide-react';
import { AuthBrand } from '@/components/AuthBrand';
import { DemoStrip } from '@/components/DemoBanner';

export function AuthLayout({ title, subtitle, children, showDemoWarning = false }: { title: string; subtitle: string; children: ReactNode; showDemoWarning?: boolean }) {
  return (
    <div className="min-h-dvh bg-[linear-gradient(180deg,#eaf8ff_0%,#f7fcff_42%,#ffffff_100%)]">
      {showDemoWarning && <DemoStrip />}
      <main className={`${showDemoWarning ? 'min-h-[calc(100dvh-24px)]' : 'min-h-dvh'} mx-auto flex w-full max-w-xl flex-col px-4 pb-8 pt-5 sm:px-6`}>
        <header className="flex justify-center py-5">
          <AuthBrand compact />
        </header>

        <div className="mb-4 text-center">
          <h1 className="text-2xl font-extrabold tracking-tight text-[#172b59]">{title}</h1>
          <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-slate-600">{subtitle}</p>
        </div>

        <section className="rounded-[28px] border border-white bg-white/95 p-5 shadow-[0_10px_34px_rgba(27,70,120,0.10)] sm:p-7">
          {children}
        </section>

        <div className="mt-5 grid grid-cols-3 gap-2 text-center text-[10px] font-semibold text-slate-500 sm:text-xs">
          <span className="flex flex-col items-center gap-1 rounded-2xl bg-white/70 px-2 py-3 ring-1 ring-sky-100"><TrainFront className="size-5 text-brand-600" />Demo journeys</span>
          <span className="flex flex-col items-center gap-1 rounded-2xl bg-white/70 px-2 py-3 ring-1 ring-sky-100"><Wallet className="size-5 text-brand-600" />Sandbox wallet</span>
          <span className="flex flex-col items-center gap-1 rounded-2xl bg-white/70 px-2 py-3 ring-1 ring-sky-100"><QrCode className="size-5 text-brand-600" />Sample tickets</span>
        </div>
        <p className="mt-5 text-center text-[11px] leading-relaxed text-slate-500">Independent prototype · Not an official Indian Railways, CRIS, IRCTC or RailOne product.</p>
      </main>
    </div>
  );
}
