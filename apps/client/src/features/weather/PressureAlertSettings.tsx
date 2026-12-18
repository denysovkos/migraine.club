'use client';

import { Gauge, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';

import { PRESSURE_THRESHOLD_OPTIONS_HPA } from '@/services/pressure/pressureOutlook';

type Settings = { hasLocation: boolean; thresholdHpa: number | null };

const OFF = 'off';

type Props = {
  /** Bump to refetch, e.g. after the location form saves. */
  refreshKey?: number;
};

export function PressureAlertSettings({ refreshKey = 0 }: Props) {
  const t = useTranslations('PressureOutlook');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/user/pressure-alert');
      if (!res.ok) {
        throw new Error('load failed');
      }
      setSettings(await res.json());
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const onChange = async (value: string) => {
    const thresholdHpa = value === OFF ? null : Number(value);
    setSaving(true);
    setStatus('idle');
    try {
      const res = await fetch('/api/user/pressure-alert', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ thresholdHpa }),
      });
      if (!res.ok) {
        throw new Error('save failed');
      }
      setSettings(await res.json());
      setStatus('saved');
    } catch {
      setStatus('error');
    } finally {
      setSaving(false);
    }
  };

  // Keep a custom value (set via API) selectable instead of silently showing "Off".
  const options: number[] = [...PRESSURE_THRESHOLD_OPTIONS_HPA];
  if (settings?.thresholdHpa != null && !options.includes(settings.thresholdHpa)) {
    options.push(settings.thresholdHpa);
    options.sort((a, b) => a - b);
  }

  const selected = settings?.thresholdHpa ?? null;
  const chip = (key: string, label: string, value: number | null) => (
    <button
      key={key}
      type="button"
      role="radio"
      aria-checked={selected === value}
      data-active={selected === value}
      disabled={saving}
      onClick={() => onChange(value === null ? OFF : String(value))}
      className="mc-tnum min-h-10 rounded-full border border-[var(--mc-border-strong)] px-4 text-sm font-semibold text-[var(--mc-fg-2)] transition-colors data-[active=true]:border-[var(--mc-brand)] data-[active=true]:bg-[var(--mc-brand)] data-[active=true]:text-[var(--mc-brand-fg)] disabled:opacity-60"
    >
      {label}
    </button>
  );

  return (
    <section className="mc-card mt-4" aria-labelledby="pressure-alert-title" data-testid="pressure-alert-settings">
      <div className="flex items-start gap-3">
        <Gauge className="mt-0.5 size-5 shrink-0 text-[var(--mc-fg-muted)]" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 id="pressure-alert-title" className="text-base font-semibold text-[var(--mc-fg)]">{t('settings_title')}</h3>
          <p className="mt-1 text-sm text-[var(--mc-fg-muted)]">{t('settings_description')}</p>
        </div>
      </div>

      {settings === null && status !== 'error' && (
        <Loader2 className="mt-4 size-5 animate-spin text-[var(--mc-fg-faint)]" />
      )}

      {settings && !settings.hasLocation && (
        <p className="mt-4 rounded-2xl bg-[var(--mc-bg-subtle)] p-3 text-sm text-[var(--mc-fg-muted)]">{t('settings_no_location')}</p>
      )}

      {settings?.hasLocation && (
        <>
          <p id="pressure-threshold-label" className="mt-4 text-sm font-medium text-[var(--mc-fg)]">{t('settings_label')}</p>
          <div role="radiogroup" aria-labelledby="pressure-threshold-label" className="mt-2 flex flex-wrap gap-2">
            {chip(OFF, t('option_off'), null)}
            {options.map(v => chip(String(v), t('chip_hpa', { value: v }), v))}
          </div>
          <div className="mt-2 flex items-center gap-2 empty:hidden" aria-live="polite">
            {saving && <Loader2 className="size-4 animate-spin text-[var(--mc-fg-faint)]" />}
            {status === 'saved' && !saving && (
              <span role="status" className="text-sm font-medium text-[var(--mc-good-fg)]">{t('settings_saved')}</span>
            )}
          </div>
        </>
      )}

      {status === 'error' && (
        <p role="alert" className="mt-3 text-sm text-[var(--mc-bad-fg)]">{t('settings_error')}</p>
      )}

      {settings?.hasLocation && (
        <p className="mt-2 text-xs text-[var(--mc-fg-faint)]">{t('settings_push_hint')}</p>
      )}
    </section>
  );
}
