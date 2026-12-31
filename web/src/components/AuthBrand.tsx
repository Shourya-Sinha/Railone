export function AuthBrand({ compact = false, showPrototype = false }: { compact?: boolean; showPrototype?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1" role="img" aria-label="RailOne">
      <div aria-hidden="true" className={`select-none text-[#202a34] tracking-[-0.055em] ${compact ? 'text-[30px]' : 'text-[38px] sm:text-[42px]'}`}>
        <span className="font-light">Ra<span className="relative inline-block">ı<span className="absolute left-1/2 top-[0.18em] size-[0.13em] -translate-x-1/2 rounded-full bg-[#e56a50]" /></span>l</span><span className="font-extrabold">One</span>
      </div>
      {showPrototype && <span className="text-[9px] font-bold uppercase tracking-[0.24em] text-slate-500">Demo prototype</span>}
    </div>
  );
}
