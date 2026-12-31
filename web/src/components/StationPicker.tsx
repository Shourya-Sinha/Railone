import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { ArrowUpRight, Clock, Clock3, MapPin, Mic, Search, SearchX, Star, TrainFront, X } from 'lucide-react';
import { api } from '@/lib/api';
import { addRecentStation, clearRecentStations, getRecentStations } from '@/lib/recent';
import type { Station } from '@/lib/types';
import { useDebounce } from '@/hooks/useDebounce';
import { Sheet } from './ui/Sheet';
import { Skeleton } from './ui/feedback';

function Highlight({ text, q }: { text: string; q: string }) {
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-saffron-100 px-0.5 text-inherit">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

/** Full-screen (mobile) / modal (desktop) station search with autocomplete, recents and popular stations. */
export function StationPickerSheet({ open, onClose, onSelect, title, excludeCode, appearance = 'default', searchLabel }: { open: boolean; onClose: () => void; onSelect: (s: Station) => void; title: string; excludeCode?: string; appearance?: 'default' | 'unreserved'; searchLabel?: string }) {
  const unreserved = appearance === 'unreserved';
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<Station[]>([]);
  const debounced = useDebounce(q.trim(), 160);
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQ('');
      setActive(0);
      setRecent(getRecentStations());
    }
  }, [open]);

  const catalog = useQuery({
    queryKey: ['stations', 'catalog-all'],
    queryFn: () => api<{ results: Station[] }>('/stations?limit=500'),
    enabled: open,
    staleTime: 30 * 60_000,
  });
  const search = useQuery({
    queryKey: ['stations', debounced],
    queryFn: ({ signal }) => api<{ results: Station[] }>(`/stations?q=${encodeURIComponent(debounced)}&limit=12`, { signal }),
    enabled: open && debounced.length > 0,
    staleTime: 5 * 60_000,
  });
  const popular = useQuery({
    queryKey: ['stations', 'popular'],
    queryFn: () => api<{ results: Station[] }>('/stations/popular'),
    enabled: open && !unreserved,
    staleTime: 30 * 60_000,
  });
  const recentForDisplay = useMemo(() => recent.map((station) => {
    const match = catalog.data?.results.find((item) => item.code === station.code);
    return { ...match, ...station, state: station.state ?? match?.state };
  }), [catalog.data, recent]);

  const localResults = useMemo(() => {
    if (!debounced) return [];
    const needle = debounced.toLocaleLowerCase();
    return (catalog.data?.results ?? []).filter((station) =>
      [station.code, station.name, station.city, station.state ?? ''].some((value) => value.toLocaleLowerCase().includes(needle)),
    ).slice(0, 12);
  }, [catalog.data, debounced]);
  const results = useMemo(() => (debounced ? search.data?.results ?? localResults : []), [debounced, localResults, search.data]);
  useEffect(() => { setActive(0); }, [debounced]);

  const choose = (s: Station) => {
    if (s.code === excludeCode) return;
    addRecentStation(s);
    onSelect(s);
    onClose();
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!results.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); const s = results[active]; if (s) choose(s); }
  };

  const Row = ({ s, idx, icon }: { s: Station; idx?: number; icon: React.ReactNode }) => {
    const disabled = s.code === excludeCode;
    if (unreserved) {
      return (
        <li
          id={idx != null ? `${listId}-${idx}` : undefined}
          role="option"
          aria-selected={idx != null ? idx === active : undefined}
          aria-disabled={disabled || undefined}
          onClick={() => choose(s)}
          onMouseEnter={() => idx != null && setActive(idx)}
          className={clsx('flex min-h-[64px] cursor-pointer items-center gap-3 rounded-xl px-2.5 text-left', idx === active && idx != null && 'bg-[#F4FAF9]', disabled && 'cursor-not-allowed')}
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-medium tracking-wide text-[#303236]">{s.name.toLocaleUpperCase()} - {s.code}</span>
            <span className="mt-0.5 block truncate text-[13px] text-[#969A9D]">{(s.state ?? s.city).toLocaleUpperCase()}</span>
          </span>
          <ArrowUpRight className="size-5 shrink-0 text-[#81868A]" aria-hidden />
        </li>
      );
    }
    return (
      <li
        id={idx != null ? `${listId}-${idx}` : undefined}
        role="option"
        aria-selected={idx === active}
        aria-disabled={disabled || undefined}
        onClick={() => choose(s)}
        onMouseEnter={() => idx != null && setActive(idx)}
        className={clsx('flex min-h-14 cursor-pointer items-center gap-3 rounded-xl px-3 py-2', idx === active && idx != null && 'bg-brand-50', disabled && 'cursor-not-allowed opacity-45')}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-slate-900"><Highlight text={s.name} q={debounced} /></span>
          <span className="block truncate text-xs text-slate-500">{s.city}{s.state ? `, ${s.state}` : ''}{disabled ? ' · already selected' : ''}</span>
        </span>
        <span className="rounded-md bg-brand-800 px-2 py-1 font-mono text-xs font-bold tracking-wide text-white"><Highlight text={s.code} q={debounced} /></span>
      </li>
    );
  };

  if (unreserved) {
    const recentOptions = recentForDisplay;
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title={title}
        fullScreen
        contentClassName=""
        header={(
          <header className="relative flex h-[76px] shrink-0 items-center justify-center bg-white px-5">
            <h2 className="text-[20px] font-extrabold tracking-tight text-[#142c5d]">Search Station</h2>
            <button data-close type="button" onClick={onClose} aria-label="Close station search" className="absolute left-[10px] flex size-12 items-center justify-center rounded-full border-2 border-[#d6edf2] text-[#1267b7] transition hover:bg-sky-50">
              <X className="size-5" />
            </button>
          </header>
        )}
      >
        <div className="min-h-full bg-white pb-8">
          <h3 className="mb-3 ml-7 mt-9 text-[18px] font-bold tracking-tight text-[#142c5d]">{searchLabel ?? 'Source'}</h3>
          <div className="mx-[10px] rounded-full p-[1.5px]" style={{ background: 'linear-gradient(100deg, #47bfd1 0%, #46c690 100%)' }}>
            <div className="flex h-[56px] items-center gap-3 rounded-full bg-white px-3.5">
              <Search className="size-5 shrink-0 text-[#7a8085]" aria-hidden />
              <input
                ref={inputRef}
                data-autofocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={onKey}
                placeholder="Select Station"
                aria-label={`Search ${searchLabel?.toLocaleLowerCase() ?? 'station'}`}
                role="combobox"
                aria-expanded={results.length > 0}
                aria-controls={listId}
                aria-activedescendant={results.length ? `${listId}-${active}` : undefined}
                autoComplete="off"
                className="h-full min-w-0 flex-1 border-0 bg-transparent p-0 font-serif text-[16px] text-[#34383c] outline-none placeholder:text-[#969a9d] focus:ring-0"
              />
              <Mic className="size-[22px] shrink-0 text-[#7b8085]" aria-hidden />
            </div>
          </div>

          {debounced ? (
            <div className="mt-5 px-3">
              {search.isPending ? (
                <div className="space-y-2" role="status" aria-label="Searching stations">
                  {[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}
                </div>
              ) : search.isError && !catalog.data ? (
                <p role="alert" className="py-8 text-center text-sm text-red-600">Couldn't search stations. Check your connection or reopen this picker while online to cache stations.</p>
              ) : results.length === 0 ? (
                <div className="flex flex-col items-center py-10 text-center">
                  <SearchX className="mb-3 size-9 text-slate-300" />
                  <p className="font-semibold text-slate-800">No station matches “{debounced}”</p>
                  <p className="mt-1 max-w-xs text-sm text-slate-500">Try a station name, city or code.</p>
                </div>
              ) : (
                <ul id={listId} role="listbox" aria-label="Matching stations" className="divide-y divide-[#f0f1f1]">
                  {results.map((station, index) => <Row key={station.code} s={station} idx={index} icon={<MapPin className="size-4" />} />)}
                </ul>
              )}
              {search.isError && catalog.data && results.length > 0 ? <p className="mt-2 text-center text-xs text-amber-800">Showing cached station matches. Recheck route details when online.</p> : null}
            </div>
          ) : (
            <section className="mt-4 px-3" aria-labelledby="recent-station-searches">
              <h3 id="recent-station-searches" className="mb-2 flex items-center gap-2.5 text-[15px] font-medium text-[#1c2c4c]">
                <Clock3 className="size-[21px] text-[#142c5d]" aria-hidden />
                Recent Station Searches
              </h3>
              {recentOptions.length > 0 ? (
                <ul role="listbox" aria-label="Recent station searches" className="divide-y divide-transparent">
                  {recentOptions.map((station) => <Row key={station.code} s={station} icon={<Clock className="size-4" />} />)}
                </ul>
              ) : <p className="px-1 py-2 text-sm text-[#969a9d]">Your recent station searches will appear here.</p>}
            </section>
          )}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet open={open} onClose={onClose} title={title} fullHeight>
      <div className="sticky top-0 z-10 -mx-1 bg-white px-1 pb-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-5 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            ref={inputRef}
            data-autofocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Station name, city or code (e.g. PNBE)"
            aria-label="Search stations"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={listId}
            aria-activedescendant={results.length ? `${listId}-${active}` : undefined}
            autoComplete="off"
            className="h-12 w-full rounded-xl border border-slate-300 bg-slate-50 pl-11 pr-11 text-[15px] focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-brand-100"
          />
          {q && (
            <button type="button" onClick={() => { setQ(''); inputRef.current?.focus(); }} className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:text-slate-600" aria-label="Clear search">
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      {debounced ? (
        <>
          {search.isPending ? (
            <div className="space-y-2" role="status" aria-label="Searching stations">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}
            </div>
          ) : search.isError && !catalog.data ? (
            <p role="alert" className="py-8 text-center text-sm text-red-600">Couldn't search stations. Check your connection or reopen this picker while online to cache stations.</p>
          ) : results.length === 0 ? (
            <div className="flex flex-col items-center py-10 text-center">
              <SearchX className="mb-3 size-10 text-slate-300" />
              <p className="font-semibold text-slate-800">No station matches “{debounced}”</p>
              <p className="mt-1 max-w-xs text-sm text-slate-500">Check the spelling, or try the city name or station code. This demo uses a limited sample dataset.</p>
            </div>
          ) : (
            <ul id={listId} role="listbox" aria-label="Matching stations" className="space-y-0.5">
              {results.map((s, i) => <Row key={s.code} s={s} idx={i} icon={<MapPin className="size-4" />} />)}
            </ul>
          )}
          {search.isError && catalog.data && results.length > 0 ? <p className="mt-2 text-center text-xs text-amber-800">Showing cached station data. Recheck route details when online.</p> : null}
        </>
      ) : (
        <div className="space-y-5">
          {recent.length > 0 && (
            <section>
              <div className="mb-1 flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Recent searches</h3>
                <button type="button" className="h-8 text-xs font-semibold text-brand-700" onClick={() => { clearRecentStations(); setRecent([]); }}>Clear</button>
              </div>
              <ul role="listbox" aria-label="Recent stations" className="space-y-0.5">
                {recent.map((s) => <Row key={s.code} s={s} icon={<Clock className="size-4" />} />)}
              </ul>
            </section>
          )}
          <section>
            <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-slate-500">Popular stations</h3>
            {popular.isPending ? (
              <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}</div>
            ) : (
              <ul role="listbox" aria-label="Popular stations" className="space-y-0.5">
                {(popular.data?.results ?? []).map((s) => <Row key={s.code} s={s} icon={<Star className="size-4" />} />)}
              </ul>
            )}
          </section>
        </div>
      )}
    </Sheet>
  );
}

/** Tappable field that opens the station picker. */
export function StationField({ label, value, onChange, error, excludeCode, placeholder = 'Select station', id, appearance = 'default' }: { label: string; value: Station | null; onChange: (s: Station) => void; error?: string; excludeCode?: string; placeholder?: string; id?: string; appearance?: 'default' | 'unreserved' }) {
  const [open, setOpen] = useState(false);
  const unreserved = appearance === 'unreserved';
  return (
    <div>
      <button
        id={id}
        type="button"
        onClick={() => setOpen(true)}
        aria-invalid={!!error || undefined}
        aria-label={`${label}: ${value ? `${value.name} (${value.code})` : 'not selected'}`}
        className={clsx('flex w-full items-center gap-3 text-left transition', unreserved ? 'min-h-[58px] rounded-none px-0 py-1 hover:bg-transparent' : 'rounded-xl px-1 py-2 hover:bg-slate-50', error && 'bg-red-50/60')}
      >
        {unreserved && <TrainFront className="size-7 shrink-0 text-[#777a7e]" aria-hidden />}
        <span className="min-w-0 flex-1">
          {unreserved ? (
            <>
              <span className="block text-[14px] font-medium text-[#5c9eaa]">{label}</span>
              <span className={clsx('mt-0.5 block truncate text-[15px] tracking-wide', value ? 'font-semibold text-slate-700' : 'text-[#c4c9ce]')}>
                {value ? `${value.name.toLocaleUpperCase()}, ${value.code}` : placeholder}
              </span>
            </>
          ) : (
            <>
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</span>
              {value ? (
                <span className="mt-0.5 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold tracking-tight text-slate-900">{value.code}</span>
                  <span className="truncate text-sm text-slate-600">{value.name}</span>
                </span>
              ) : (
                <span className="mt-0.5 block text-lg font-semibold text-slate-400">{placeholder}</span>
              )}
            </>
          )}
        </span>
      </button>
      {error && <p role="alert" className="px-1 text-sm text-red-600">{error}</p>}
      <StationPickerSheet
        open={open}
        onClose={() => setOpen(false)}
        onSelect={onChange}
        title={unreserved ? 'Search Station' : `Select ${label.toLowerCase()} station`}
        searchLabel={label === 'From' ? 'Source' : 'Destination'}
        appearance={unreserved ? 'unreserved' : 'default'}
        excludeCode={excludeCode}
      />
    </div>
  );
}
