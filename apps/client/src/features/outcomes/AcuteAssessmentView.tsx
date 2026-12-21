'use client';

import type { AcuteAssessment } from '@/features/quickAdd/acuteMedsApi';
import { useFormatter, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { fetchAcuteAssessment } from '@/features/quickAdd/acuteMedsApi';

type Medication = AcuteAssessment['medications'][number];

/**
 * Whether each acute medication works well enough: relief within about 2
 * hours that lasts 24 hours, in at least 3 of 4 treatments. Shows nothing
 * before the first acute dose.
 */
export function AcuteAssessmentView() {
  const t = useTranslations('AcuteAssessment');
  const format = useFormatter();
  const [data, setData] = useState<AcuteAssessment | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchAcuteAssessment(controller.signal).then(setData).catch(() => {
      if (!controller.signal.aborted) {
        setFailed(true);
      }
    });
    return () => controller.abort();
  }, []);

  if (failed) {
    return <p role="alert" className="text-sm text-muted-foreground">{t('load_error')}</p>;
  }
  if (!data || data.medications.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4" aria-labelledby="acute-assessment-title">
      <div className="space-y-1">
        <h2 id="acute-assessment-title" className="text-lg font-semibold">{t('title')}</h2>
        <p className="text-sm text-muted-foreground">{t('intro', { days: data.days })}</p>
      </div>

      {data.openQuestions.length > 0 && (
        <div className="mc-card p-4">
          <h3 className="text-sm font-medium">{t('open_title')}</h3>
          <ul className="mt-1 divide-y">
            {data.openQuestions.map(dose => (
              <li key={dose.doseId}>
                <Link href={`/quick/dose/${dose.doseId}`} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0 break-words">
                    {dose.medicationLabel}
                    <span className="block text-xs text-muted-foreground">
                      {format.dateTime(new Date(dose.takenAt), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium text-primary">{t('open_action')}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {data.medications.map(m => <MedicationCard key={m.medicationId} medication={m} needed={data.minJudged} />)}
      </div>
      <p className="text-xs text-muted-foreground">{t('note')}</p>
    </section>
  );
}

function MedicationCard({ medication: m, needed }: { medication: Medication; needed: number }) {
  const t = useTranslations('AcuteAssessment');
  const rows = ([
    ['wore_off', m.woreOff],
    ['partly', m.partly],
    ['not_helped', m.notHelped],
    ['back_to_normal', m.backToNormal],
    ['unanswered', m.unanswered],
  ] as const).filter(([, n]) => n > 0);

  return (
    <article className="mc-card p-4" aria-label={m.medicationLabel}>
      <h3 className="break-words text-base font-semibold">{m.medicationLabel}</h3>
      {m.judged > 0 && (
        <div className="mt-3">
          <div className="text-2xl font-semibold tabular-nums">{t('worked_value', { worked: m.worked, judged: m.judged })}</div>
          <div className="text-sm text-muted-foreground">{t('worked')}</div>
        </div>
      )}
      <p className="mt-3 text-sm">
        {m.verdict === 'TOO_FEW'
          ? t('verdict_too_few', { judged: m.judged, needed })
          : t(m.verdict === 'WORKS' ? 'verdict_works' : 'verdict_falls_short')}
      </p>
      {rows.length > 0 && (
        <dl className="mt-3 divide-y border-t text-sm">
          {rows.map(([key, n]) => (
            <div key={key} className="flex justify-between gap-3 py-2">
              <dt className="text-muted-foreground">{t(key)}</dt>
              <dd className="tabular-nums">{n}</dd>
            </div>
          ))}
        </dl>
      )}
    </article>
  );
}
