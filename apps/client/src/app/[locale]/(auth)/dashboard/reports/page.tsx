import { CalendarCheck2, CalendarDays, CalendarRange, ClipboardList, FileText, Scale } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { TitleBar } from '@/features/dashboard/TitleBar';

export default async function ReportsPage() {
  const t = await getTranslations('Reports');

  return (
    <>
      <TitleBar
        title={t('title')}
        description={t('description')}
      />
      <div className="space-y-4">
        <div className="rounded-lg border bg-card p-4">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-base font-semibold">
                <CalendarRange className="size-5" />
                {t('monthly_title')}
              </div>
              <div className="mt-1 text-sm text-muted-foreground">
                {t('monthly_description')}
              </div>
            </div>
            <Button asChild className="min-h-11 shrink-0">
              <Link href="/dashboard/reports/monthly">{t('monthly_button')}</Link>
            </Button>
          </div>
        </div>

        <div className="rounded-lg border bg-card p-4">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-base font-semibold">
                <FileText className="size-5" />
                {t('clinician_title')}
              </div>
              <div className="mt-1 text-sm text-muted-foreground">
                {t('clinician_description')}
              </div>
            </div>
            <Button asChild className="min-h-11 shrink-0">
              <Link href="/dashboard/reports/clinician">{t('clinician_button')}</Link>
            </Button>
          </div>
        </div>

        <div className="rounded-lg border bg-card p-4">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-base font-semibold">
                <CalendarDays className="size-5" />
                {t('calendar_title')}
              </div>
              <div className="mt-1 text-sm text-muted-foreground">
                {t('calendar_description')}
              </div>
            </div>
            <Button asChild className="min-h-11 shrink-0">
              <Link href="/dashboard/reports/calendar">{t('calendar_button')}</Link>
            </Button>
          </div>
        </div>

        <div className="rounded-lg border bg-card p-4">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-base font-semibold">
                <CalendarCheck2 className="size-5" />
                {t('appointment_prep_title')}
              </div>
              <div className="mt-1 text-sm text-muted-foreground">
                {t('appointment_prep_description')}
              </div>
            </div>
            <Button asChild className="min-h-11 shrink-0">
              <Link href="/dashboard/reports/appointment-prep">{t('appointment_prep_button')}</Link>
            </Button>
          </div>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-base font-semibold">
                <ClipboardList className="size-5" />
                {t('treatments_title')}
              </div>
              <div className="mt-1 text-sm text-muted-foreground">
                {t('treatments_description')}
              </div>
            </div>
            <Button asChild className="min-h-11 shrink-0">
              <Link href="/dashboard/reports/treatments">{t('treatments_button')}</Link>
            </Button>
          </div>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-base font-semibold">
                <Scale className="size-5" />
                {t('evidence_title')}
              </div>
              <div className="mt-1 text-sm text-muted-foreground">
                {t('evidence_description')}
              </div>
            </div>
            <Button asChild className="min-h-11 shrink-0">
              <Link href="/dashboard/reports/evidence">{t('evidence_button')}</Link>
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
