export function AuthBrand({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-1" aria-label="RailOne">
      <div className={`select-none text-[#202a34] tracking-[-0.055em] ${compact ? 'text-[30px]' : 'text-[38px] sm:text-[42px]'}`}>
        <span className="font-light">Rail</span><span className="font-extrabold">One</span>
      </div>
      {/* <span className="text-[9px] font-bold uppercase tracking-[0.24em] text-slate-500">Demo prototype</span> */}
    </div>
  );
}
