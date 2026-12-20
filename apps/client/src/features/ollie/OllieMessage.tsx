'use client';

import type { GrowthItem } from './growth';
import type { OllieState } from './ollieState';
import { useTranslations } from 'next-intl';

import { Ollie } from './Ollie';

type Copy = { kicker: string; title: string; text: string };

function useOllieCopy(state: OllieState): Copy {
  const t = useTranslations('Ollie');
  const { days, count } = state.values;
  const greeting = state.greeting === 'morning'
    ? t('greeting_morning')
    : state.greeting === 'afternoon'
      ? t('greeting_afternoon')
      : t('greeting_evening');

  switch (state.pose) {
    case 'ask':
      return { kicker: greeting, title: t('ask_title'), text: t('ask_text') };
    case 'missed':
      return { kicker: greeting, title: t('missed_title', { count }), text: t('missed_text') };
    case 'milestone':
      return { kicker: t('milestone_kicker', { days }), title: t('milestone_title', { days }), text: t('milestone_text') };
    case 'headache':
      return { kicker: t('headache_kicker'), title: t('headache_title'), text: t('headache_text') };
    case 'migraine':
      return { kicker: t('migraine_kicker'), title: t('migraine_title'), text: t('migraine_text') };
    case 'rest':
      return { kicker: t('rest_kicker'), title: t('rest_title'), text: t('rest_text') };
    default:
      return { kicker: t('good_kicker'), title: t('good_title'), text: t('good_text') };
  }
}

/** Ollie and what Ollie has to say about today, at the top of the check-in card. */
export function OllieMessage({ state, items = [], unlocked = null }: {
  state: OllieState;
  /** What Ollie wears, earned with logged days (see growth.ts). */
  items?: GrowthItem[];
  /** The item today's entry earned, announced once under the message. */
  unlocked?: { days: number; item: GrowthItem } | null;
}) {
  const copy = useOllieCopy(state);
  const t = useTranslations('Ollie');
  return (
    <div className="flex items-center gap-3" data-testid="ollie" data-pose={state.pose}>
      <Ollie pose={state.pose} size={92} items={items} />
      <div className="min-w-0" aria-live="polite">
        <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--mc-ollie-kicker, var(--mc-fg-muted))' }}>
          {copy.kicker}
        </p>
        <p className="mt-1 text-[19px] font-bold leading-snug md:text-[21px]" style={{ color: 'var(--mc-fg)' }}>
          {copy.title}
        </p>
        <p className="mt-1 text-[13.5px] leading-snug" style={{ color: 'var(--mc-fg-2)' }}>
          {copy.text}
        </p>
        {unlocked && (
          <p className="mc-chip mt-2 text-[12px] font-semibold" data-testid="ollie-unlock" data-item={unlocked.item}>
            {t(`grow_${unlocked.item}`, { days: unlocked.days })}
          </p>
        )}
      </div>
    </div>
  );
}

/** Placeholder of the same height while today's diary loads, so the card does not jump. */
export function OllieMessageSkeleton() {
  return <div className="h-[110px]" aria-hidden data-testid="ollie-skeleton" />;
}
