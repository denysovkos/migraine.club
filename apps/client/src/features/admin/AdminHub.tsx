'use client';

import type { CountKey } from './adminHubData';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { ProtectFallback } from '@/features/auth/ProtectFallback';
import { useUserRole } from '@/hooks/useModeration';
import { cn } from '@/utils/Helpers';

import { ADMIN_GROUPS, fetchAdminCounts } from './adminHubData';

export function AdminHub() {
  const t = useTranslations('Admin');
  const { isAdmin, loading } = useUserRole();
  const [counts, setCounts] = useState<Record<CountKey, number | null> | null>(null);

  useEffect(() => {
    if (isAdmin) {
      fetchAdminCounts().then(setCounts);
    }
  }, [isAdmin]);

  if (loading) {
    return null;
  }

  if (!isAdmin) {
    return (
      <div className="rounded-2xl border bg-card p-4">
        <ProtectFallback trigger={<span className="text-sm">{t('forbidden')}</span>} />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {ADMIN_GROUPS.map(group => (
        <section key={group.key} aria-labelledby={`admin-group-${group.key}`}>
          <h2
            id={`admin-group-${group.key}`}
            className="mb-2 px-1 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground"
          >
            {t(`groups.${group.key}`)}
          </h2>
          <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
            {group.tools.map((tool) => {
              const Icon = tool.icon;
              const count = tool.count && counts?.[tool.count];
              const waiting = typeof count === 'number' && count > 0;

              return (
                <li key={tool.key}>
                  <Link
                    href={tool.href}
                    className="flex min-h-20 items-center gap-3 px-4 py-4 transition-colors hover:bg-muted/60"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--mc-brand-soft)] text-[var(--mc-brand)]">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{t(`tools.${tool.key}.title`)}</span>
                      <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{t(`tools.${tool.key}.description`)}</span>
                      {tool.count && typeof count === 'number' && (
                        <span
                          data-testid={`admin-count-${tool.count}`}
                          className={cn(
                            'mt-2 inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold',
                            waiting ? 'bg-[var(--mc-warn-bg)] text-[var(--mc-warn-fg)]' : 'bg-muted text-muted-foreground',
                          )}
                        >
                          {t(`counts.${tool.count}`, { count })}
                        </span>
                      )}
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
