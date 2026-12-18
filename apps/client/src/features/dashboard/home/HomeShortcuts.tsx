'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';

const SHORTCUTS = [
  { key: 'attacks', href: '/dashboard/episodes' },
  { key: 'insights', href: '/dashboard/insights' },
  { key: 'outcomes', href: '/dashboard/outcomes' },
  { key: 'reports', href: '/dashboard/reports' },
] as const;

/** The four places people go from home, each with a line saying what is there. */
export function HomeShortcuts() {
  const t = useTranslations('DashboardHome');
  return (
    <nav aria-label={t('shortcuts_label')} className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
      {SHORTCUTS.map(s => (
        <Link key={s.key} href={s.href} className="mc-card block py-4" data-testid={`shortcut-${s.key}`}>
          <span className="block font-semibold" style={{ color: 'var(--mc-fg)' }}>{t(`shortcut_${s.key}`)}</span>
          <span className="mt-0.5 block text-[13px]" style={{ color: 'var(--mc-fg-muted)' }}>{t(`shortcut_${s.key}_sub`)}</span>
        </Link>
      ))}
    </nav>
  );
}
