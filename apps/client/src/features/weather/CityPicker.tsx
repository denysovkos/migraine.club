'use client';

import type { City } from './cities';
import { Loader2, Search } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { useEffect, useId, useRef, useState } from 'react';
import { MIN_QUERY_LENGTH, searchCities } from './cities';

type Props = {
  onPick: (city: City) => void;
  disabled?: boolean;
};

const DEBOUNCE_MS = 300;

type SearchState
  = | { kind: 'idle' }
    | { kind: 'loading' }
    | { kind: 'done'; cities: City[] }
    | { kind: 'error' };

/** Type-ahead city search. Picking a result hands it to onPick and clears the field. */
export function CityPicker({ onPick, disabled }: Props) {
  const t = useTranslations('WeatherSettingsForm');
  const locale = useLocale();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState<SearchState>({ kind: 'idle' });
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < MIN_QUERY_LENGTH) {
      abortRef.current?.abort();
      return undefined;
    }
    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setSearch({ kind: 'loading' });
      try {
        const cities = await searchCities(q, locale, ctrl.signal);
        if (!ctrl.signal.aborted) {
          setSearch({ kind: 'done', cities });
          setActive(0);
          setOpen(true);
        }
      } catch {
        if (!ctrl.signal.aborted) {
          setSearch({ kind: 'error' });
        }
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, locale]);

  useEffect(() => () => abortRef.current?.abort(), []);

  // A query too short to search shows nothing, whatever an earlier search found.
  const state: SearchState = query.trim().length < MIN_QUERY_LENGTH ? { kind: 'idle' } : search;
  const cities = state.kind === 'done' ? state.cities : [];
  const showList = open && cities.length > 0;

  const pick = (city: City) => {
    onPick(city);
    setQuery('');
    setSearch({ kind: 'idle' });
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showList) {
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(i => (i + 1) % cities.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(i => (i - 1 + cities.length) % cities.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const city = cities[active];
      if (city) {
        pick(city);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <label htmlFor={`${listId}-input`} className="sr-only">{t('city_search_label')}</label>
      <div className="flex h-12 items-center gap-2 rounded-2xl border border-[var(--mc-border-strong)] bg-[var(--mc-surface)] px-3 focus-within:ring-2 focus-within:ring-[var(--mc-brand)]">
        <Search className="size-4 shrink-0 text-[var(--mc-fg-faint)]" aria-hidden="true" />
        <input
          id={`${listId}-input`}
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={`${listId}-list`}
          aria-autocomplete="list"
          aria-activedescendant={showList ? `${listId}-opt-${active}` : undefined}
          autoComplete="off"
          className="h-full min-w-0 flex-1 bg-transparent text-base text-[var(--mc-fg)] outline-none placeholder:text-[var(--mc-fg-faint)]"
          placeholder={t('city_search_placeholder')}
          value={query}
          disabled={disabled}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setTimeout(setOpen, 150, false)}
          onFocus={() => setOpen(true)}
        />
        {state.kind === 'loading' && (
          <Loader2 className="size-4 shrink-0 animate-spin text-[var(--mc-fg-faint)]" aria-label={t('city_searching')} />
        )}
      </div>

      {showList && (
        <ul
          id={`${listId}-list`}
          role="listbox"
          aria-label={t('city_search_label')}
          className="absolute inset-x-0 top-[calc(100%+6px)] z-20 overflow-hidden rounded-2xl border border-[var(--mc-border)] bg-[var(--mc-surface)] py-1 shadow-lg"
        >
          {cities.map((city, i) => (
            <li
              key={city.id}
              id={`${listId}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              className="cursor-pointer px-4 py-2.5 data-[active=true]:bg-[var(--mc-bg-subtle)]"
              data-active={i === active}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                // Keep focus in the input so blur does not close the list before the pick.
                e.preventDefault();
                pick(city);
              }}
            >
              <span className="block font-medium text-[var(--mc-fg)]">{city.name}</span>
              {city.detail && <span className="block text-sm text-[var(--mc-fg-muted)]">{city.detail}</span>}
            </li>
          ))}
        </ul>
      )}

      {state.kind === 'done' && cities.length === 0 && (
        <p className="mt-2 text-sm text-[var(--mc-fg-muted)]">{t('city_no_results')}</p>
      )}
      {state.kind === 'error' && (
        <p role="alert" className="mt-2 text-sm text-[var(--mc-bad-fg)]">{t('city_search_error')}</p>
      )}
    </div>
  );
}
