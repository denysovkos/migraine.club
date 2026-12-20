'use client';

import { Sparkles } from 'lucide-react';

import { fetchWeeklyRecapEnabled, setWeeklyRecapEnabled } from '@/features/recap/recapApi';

import { SettingSwitch } from './SettingSwitch';

/**
 * The switch for Ollie's Monday push about the week that just ended. On
 * unless the user turns it off.
 */
export function WeeklyRecapSetting() {
  return (
    <SettingSwitch
      id="weekly-recap-toggle"
      icon={Sparkles}
      titleKey="weekly_recap_title"
      descriptionKey="weekly_recap_description"
      errorKey="weekly_recap_error"
      load={fetchWeeklyRecapEnabled}
      save={setWeeklyRecapEnabled}
    />
  );
}
