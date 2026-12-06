'use client';

import { ChevronLeft } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { TitleBar } from '@/features/dashboard/TitleBar';
import { activeSettingsItem, isSettingsHome, SETTINGS_GROUPS, SETTINGS_HOME } from '@/features/settings/settingsNav';
import { useSettingsLabel } from '@/features/settings/useSettingsLabel';
import { cn } from '@/utils/Helpers';

/**
 * Settings shell. The home page is the grouped hub. A settings page shows a
 * back link to the hub on phones, and the same groups as a sidebar on wide
 * screens so you can move between pages without going back.
 */
export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const t = useTranslations('Settings');
  const label = useSettingsLabel();
  const pathname = usePathname();
  const active = activeSettingsItem(pathname);

  if (isSettingsHome(pathname)) {
    return (
      <div className="mx-auto max-w-2xl">
        <TitleBar title={t('title')} description={t('description')} />
        {children}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:gap-8">
      <Link
        href={SETTINGS_HOME}
        className="-ml-1 inline-flex min-h-11 w-fit items-center gap-1 rounded-lg pr-3 text-sm font-medium text-primary hover:bg-muted/60 lg:hidden"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        {t('back')}
      </Link>

      <nav aria-label={t('title')} className="hidden w-60 shrink-0 lg:block">
        <Link href={SETTINGS_HOME} className="mb-5 block px-3 text-xl font-semibold hover:text-primary">
          {t('title')}
        </Link>
        <div className="space-y-5">
          {SETTINGS_GROUPS.map(group => (
            <div key={group.key}>
              <div className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                {t(`groups.${group.key}`)}
              </div>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = active?.key === item.key;

                  return (
                    <li key={item.key}>
                      <Link
                        href={item.href}
                        aria-current={isActive ? 'page' : undefined}
                        className={cn(
                          'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors',
                          isActive
                            ? 'bg-[var(--mc-brand-soft)] font-semibold text-[var(--mc-brand)]'
                            : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                        )}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                        {label(item)}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      <main className="min-w-0 max-w-3xl flex-1">{children}</main>
    </div>
  );
}
