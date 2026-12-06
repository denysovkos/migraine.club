'use client';

import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { SETTINGS_GROUPS } from './settingsNav';
import { useSettingsLabel } from './useSettingsLabel';

/**
 * Settings home: every setting in a few labelled groups, each row saying
 * what lives behind it, so nothing hides in a sideways-scrolling strip.
 */
export function SettingsHub() {
  const t = useTranslations('Settings');
  const label = useSettingsLabel();

  return (
    <div className="space-y-7">
      {SETTINGS_GROUPS.map(group => (
        <section key={group.key} aria-labelledby={`settings-group-${group.key}`}>
          <h2
            id={`settings-group-${group.key}`}
            className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground"
          >
            {t(`groups.${group.key}`)}
          </h2>
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
            {group.items.map((item) => {
              const Icon = item.icon;

              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--mc-brand-soft)] text-[var(--mc-brand)]">
                      <Icon className="size-[18px]" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium leading-tight">{label(item)}</span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{t(`hints.${item.key}`)}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
