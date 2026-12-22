'use client';

import type { Mapping, MappingProposal } from './importApi';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/button';

const MAIN = [
  { key: 'started', label: 'map_started' },
  { key: 'painLevel', label: 'map_pain' },
  { key: 'lasted', label: 'map_lasted' },
] as const;

const MORE = [
  { key: 'symptoms', label: 'map_symptoms' },
  { key: 'triggers', label: 'map_triggers' },
  { key: 'painPositions', label: 'map_places' },
  { key: 'attackTypes', label: 'map_type' },
  { key: 'medication', label: 'map_medication' },
  { key: 'notes', label: 'map_notes' },
] as const;

/**
 * Shows one attack of the file as it would be imported, each field with the
 * column it comes from. Usually a look and "Next" is all it takes.
 */
export function ColumnMapping(props: {
  mapping: MappingProposal;
  busy: boolean;
  onChange: (mapping: Mapping) => void;
  onNext: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('DataImport');
  const locale = useLocale();
  const { fields, dateOrder, headers, dateOptions, example } = props.mapping;
  const [dateChosen, setDateChosen] = useState(false);
  const askDate = dateOptions.length > 1;

  // The time is local to the attack, so it must not shift to this device's zone.
  const date = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(`${iso}Z`));
  const raw = (key: string) => (fields[key] === undefined ? '' : example.values[fields[key]] ?? '');

  /** What the import makes of a field; null when it cannot read it. */
  const read = (key: string): string | null => {
    if (key === 'started') {
      return askDate && !dateChosen ? raw(key) : example.started && date(example.started);
    }
    if (key === 'painLevel') {
      return example.painLevel === null ? null : t('map_pain_value', { value: example.painLevel });
    }
    if (key === 'lasted' && raw(key)) {
      return example.lastedMinutes === null
        ? null
        : t('map_duration', { hours: Math.floor(example.lastedMinutes / 60), minutes: example.lastedMinutes % 60 });
    }
    return raw(key);
  };

  const choose = (key: string, column: number | undefined) => {
    const next = { ...fields };
    // A column holds one thing: the field that had it takes this one's.
    const other = Object.keys(next).find(k => k !== key && next[k] === column);
    if (other !== undefined) {
      if (fields[key] === undefined) {
        delete next[other];
      } else {
        next[other] = fields[key];
      }
    }
    if (column === undefined) {
      delete next[key];
    } else {
      next[key] = column;
    }
    const sameDates = next.started === fields.started;
    if (!sameDates) {
      setDateChosen(false);
    }
    props.onChange({ fields: next, dateOrder: sameDates ? dateOrder : '' });
  };

  const row = ({ key, label }: { key: string; label: string }, required: boolean) => {
    const value = read(key);
    const id = `import-column-${key}`;
    return (
      <div key={key} className="grid gap-1 sm:grid-cols-[8rem_1fr_1fr] sm:items-center sm:gap-3">
        <label htmlFor={id} className="font-medium">{t(label)}</label>
        <select
          id={id}
          className="h-11 w-full min-w-0 rounded-md border bg-background px-2 text-base sm:text-sm"
          value={fields[key] ?? ''}
          disabled={props.busy}
          aria-describedby={`${id}-value`}
          onChange={e => choose(key, e.target.value === '' ? undefined : Number(e.target.value))}
        >
          {(!required || fields[key] === undefined) && <option value="">{t('map_none')}</option>}
          {headers.map((header, i) => (
            // The columns of a file have no other identity than their place.
            // eslint-disable-next-line react/no-array-index-key
            <option key={i} value={i}>{header || t('map_column', { number: i + 1 })}</option>
          ))}
        </select>
        <p
          id={`${id}-value`}
          className={value === null ? 'text-destructive' : 'line-clamp-2 break-words text-muted-foreground'}
        >
          {value === null ? t('map_unreadable') : value}
        </p>
      </div>
    );
  };

  const ready = read('started') !== null && read('painLevel') !== null && read('lasted') !== null && (!askDate || dateChosen);
  // A Listing Report sorts medication by how it helped; that needs no choice.
  const more = MORE.filter(f => f.key !== 'medication' || fields.medHelpful === undefined);

  return (
    <div className="space-y-4 rounded-lg border bg-card p-4 text-sm" data-testid="import-mapping" aria-busy={props.busy}>
      <div className="space-y-1">
        <h3 className="text-base font-semibold">{t('map_title')}</h3>
        <p className="text-muted-foreground">{t('map_hint')}</p>
      </div>

      <div className="space-y-4 sm:space-y-2">{MAIN.map(f => row(f, f.key !== 'lasted'))}</div>

      {askDate && (
        <fieldset className="space-y-2" disabled={props.busy}>
          <legend className="font-medium">{t('map_which_date')}</legend>
          <p className="text-muted-foreground">{t('map_which_date_hint', { value: raw('started') })}</p>
          {dateOptions.map(option => (
            <label key={option.order} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md border px-3">
              <input
                type="radio"
                name="import-date-order"
                className="size-4 accent-primary"
                checked={dateChosen && dateOrder === option.order}
                onChange={() => {
                  setDateChosen(true);
                  props.onChange({ fields, dateOrder: option.order });
                }}
              />
              {date(option.date)}
            </label>
          ))}
        </fieldset>
      )}

      <details>
        <summary className="flex min-h-11 cursor-pointer items-center font-medium">{t('map_more')}</summary>
        <div className="space-y-4 pt-2 sm:space-y-2">{more.map(f => row(f, false))}</div>
      </details>

      <div className="flex flex-wrap gap-2">
        <Button onClick={props.onNext} disabled={props.busy || !ready}>{t('map_next')}</Button>
        <Button variant="ghost" onClick={props.onCancel} disabled={props.busy}>{t('cancel')}</Button>
      </div>
    </div>
  );
}
