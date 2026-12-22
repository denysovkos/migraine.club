'use client';

import type { DeviceAnswer, DeviceOverview, DeviceSession } from './deviceApi';
import { Plus, Trash2 } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { showSnackbar } from '@/features/snackbar';
import { AnswerButtons } from './AnswerButtons';
import { answerDevice, deviceName, fetchDeviceOverview, removeDevice } from './deviceApi';
import { DeviceTreatmentSheet } from './DeviceTreatmentSheet';

/** Devices and nerve blocks: how often they were used and whether they helped. */
export function DeviceTreatmentsView() {
  const t = useTranslations('DeviceTreatments');
  const format = useFormatter();
  const [data, setData] = useState<DeviceOverview | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await fetchDeviceOverview());
      setError(false);
    } catch {
      setError(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const change = async (request: () => Promise<void>) => {
    setBusy(true);
    try {
      await request();
      await load();
    } catch {
      showSnackbar({ message: t('save_error') });
    } finally {
      setBusy(false);
    }
  };
  const answer = (s: DeviceSession, a: DeviceAnswer) => void change(() => answerDevice(s.id, a));

  return (
    <section className="space-y-3" aria-labelledby="device-treatments-title">
      <div>
        <h2 id="device-treatments-title" className="text-lg font-semibold">{t('title')}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t('intro')}</p>
      </div>
      <Button type="button" variant="outline" className="min-h-11 gap-2" onClick={() => setSheetOpen(true)}>
        <Plus className="size-4" aria-hidden />
        {t('log')}
      </Button>

      {!data && !error && <div className="mc-card h-24 animate-pulse" aria-busy="true" />}
      {error && <p role="alert" className="text-sm text-muted-foreground">{t('load_error')}</p>}

      {data && data.reports.length > 0 && (
        <>
          <p className="text-sm text-muted-foreground">{t('window', { days: data.days })}</p>
          <div className="grid gap-4 lg:grid-cols-2">
            {data.reports.map((r) => {
              const name = deviceName(t, r.kind, r.customName);
              return (
                <article key={`${r.kind}:${r.customName ?? ''}`} className="mc-card p-4" aria-label={name}>
                  <h3 className="break-words text-base font-semibold">{name}</h3>
                  <dl className="mt-2 divide-y text-sm">
                    {([
                      ['sessions', String(r.sessions)],
                      ['days', String(r.days)],
                      ...(r.acute > 0
                        ? [
                            ['helped', r.answered > 0 ? t('of', { count: r.helped, total: r.answered }) : '–'],
                            ['helped_partly', r.answered > 0 ? t('of', { count: r.partly, total: r.answered }) : '–'],
                          ] as const
                        : []),
                    ] as const).map(([key, value]) => (
                      <div key={key} className="flex justify-between gap-3 py-2">
                        <dt className="text-muted-foreground">{t(key)}</dt>
                        <dd className="tabular-nums">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </article>
              );
            })}
          </div>

          <h3 className="pt-2 text-base font-semibold">{t('recent')}</h3>
          <ul className="space-y-2">
            {data.recent.map((s) => {
              const name = deviceName(t, s.kind, s.customName);
              const when = format.dateTime(new Date(s.usedAt), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
              return (
                <li key={s.id} className="mc-card space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-medium">{name}</p>
                      <p className="text-sm text-muted-foreground">
                        {[when, t(`purpose_${s.purpose}`), s.durationMinutes ? t('minutes', { value: s.durationMinutes }) : null].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 shrink-0"
                      aria-label={t('remove', { treatment: name, when })}
                      disabled={busy}
                      onClick={() => void change(() => removeDevice(s.id))}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  </div>
                  {s.purpose === 'acute' && (
                    <AnswerButtons label={`${t('question')} ${name}, ${when}`} value={s.helped} disabled={busy} onAnswer={a => answer(s, a)} />
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <DeviceTreatmentSheet open={sheetOpen} onOpenChange={setSheetOpen} onDidLog={() => void load()} />
    </section>
  );
}
