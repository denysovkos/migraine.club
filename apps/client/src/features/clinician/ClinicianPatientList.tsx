'use client';

import type { ClinicianPatient } from './clinicianApi';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { fetchClinicianPatients, removeClinicianPatient } from './clinicianApi';

const STATUS_VARIANT = {
  active: 'default',
  paused: 'secondary',
  expired: 'outline',
  revoked: 'destructive',
} as const;

/** The verified doctor's patients: every share link they added. */
export function ClinicianPatientList() {
  const t = useTranslations('ClinicianPortal');
  const locale = useLocale();
  const [patients, setPatients] = useState<ClinicianPatient[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchClinicianPatients()
      .then((rows) => {
        if (!cancelled) {
          setPatients(rows);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(locale) : null);

  async function remove(id: string) {
    setBusyId(id);
    try {
      await removeClinicianPatient(id);
      setPatients(prev => prev?.filter(p => p.id !== id) ?? null);
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  }

  if (failed) {
    return <p role="alert" className="text-destructive">{t('load_error')}</p>;
  }
  if (!patients) {
    return <p className="text-muted-foreground">{t('loading')}</p>;
  }
  if (patients.length === 0) {
    return (
      <div className="rounded-xl border p-6 text-center">
        <p className="font-medium">{t('empty_title')}</p>
        <p className="mt-2 text-sm text-muted-foreground">{t('empty_description')}</p>
      </div>
    );
  }

  return (
    <ul className="space-y-3" aria-label={t('list_label')}>
      {patients.map((p) => {
        const range = p.dateRange.start || p.dateRange.end
          ? t('date_range', { from: date(p.dateRange.start) ?? '…', to: date(p.dateRange.end) ?? '…' })
          : t('all_time');
        return (
          <li key={p.id} className="flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center" data-testid="clinician-patient">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-medium">{p.patientDisplayName}</span>
                <Badge variant={STATUS_VARIANT[p.status]}>{t(`status_${p.status}`)}</Badge>
              </div>
              {p.label && <p className="mt-1 text-sm">{p.label}</p>}
              <p className="mt-1 text-sm text-muted-foreground">
                {range}
                {' · '}
                {t('access_until', { date: date(p.expiresAt) ?? '' })}
              </p>
              {p.lastAccessedAt && (
                <p className="text-xs text-muted-foreground">{t('last_opened', { date: date(p.lastAccessedAt) ?? '' })}</p>
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              {p.status === 'active' && (
                <Button asChild size="sm">
                  <Link href={`/dashboard/clinician/${p.id}`}>{t('open_report')}</Link>
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => remove(p.id)}
                disabled={busyId === p.id}
                aria-label={t('remove_label', { name: p.patientDisplayName })}
              >
                {t('remove')}
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
