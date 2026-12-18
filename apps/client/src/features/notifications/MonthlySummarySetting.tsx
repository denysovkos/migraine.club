'use client';

import { CalendarRange } from 'lucide-react';

import { fetchMonthlySummaryEnabled, setMonthlySummaryEnabled } from '@/features/reports/monthly/monthlySummaryApi';

import { SettingSwitch } from './SettingSwitch';

/**
 * The switch for the push with last month's summary, sent on the first days
 * of each month. On unless the user turns it off.
 */
export function MonthlySummarySetting() {
  return (
    <SettingSwitch
      id="monthly-summary-toggle"
      icon={CalendarRange}
      titleKey="monthly_summary_title"
      descriptionKey="monthly_summary_description"
      errorKey="monthly_summary_error"
      load={fetchMonthlySummaryEnabled}
      save={setMonthlySummaryEnabled}
    />
  );
}
