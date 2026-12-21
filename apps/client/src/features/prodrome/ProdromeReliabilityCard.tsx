'use client';

import type { ProdromeOverview } from './prodromeApi';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { phaseSymptomKey } from '@/features/episodes/attackPhases';
import { fetchProdromes } from './prodromeApi';

/** How often an attack really followed this person's warning signs. */
export function ProdromeReliabilityCard() {
  const t = useTranslations('Prodrome');
  const tSigns = useTranslations('AttackPhases');
  const [data, setData] = useState<ProdromeOverview | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchProdromes(controller.signal).then(setData).catch(() => {}); // one card of many: left out when it cannot load
    return () => controller.abort();
  }, []);

  if (!data) {
    return null;
  }
  const { answered, followed, minAnswered, medianHours, signs } = data;

  return (
    <section className="mc-card" aria-labelledby="prodrome-reliability-title">
      <h2 id="prodrome-reliability-title" className="text-base font-semibold">{t('card_title')}</h2>
      {answered < minAnswered
        ? <p className="mt-2 text-sm text-muted-foreground">{t('card_empty', { needed: minAnswered, answered })}</p>
        : (
            <>
              <div className="mt-3 text-2xl font-semibold tabular-nums">{t('card_value', { followed, answered })}</div>
              <p className="text-sm text-muted-foreground">
                {t('card_value_label')}
                {medianHours !== null && `. ${t('card_median', { hours: Math.max(1, Math.round(medianHours)) })}`}
              </p>
              {signs.length > 0 && (
                <>
                  <h3 className="mt-4 text-sm font-medium">{t('card_signs')}</h3>
                  <dl className="mt-1 divide-y text-sm">
                    {signs.map(s => (
                      <div key={s.symptom} className="flex justify-between gap-3 py-2">
                        <dt className="text-muted-foreground">{tSigns(phaseSymptomKey('prodrome', s.symptom))}</dt>
                        <dd className="tabular-nums">{t('card_value', { followed: s.followed, answered: s.times })}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}
              <p className="mt-4 text-xs text-muted-foreground">{t('card_note')}</p>
            </>
          )}
    </section>
  );
}
