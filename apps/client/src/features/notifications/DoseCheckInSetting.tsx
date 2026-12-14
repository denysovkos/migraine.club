'use client';

import { Pill } from 'lucide-react';

import { fetchDoseCheckInEnabled, setDoseCheckInEnabled } from '@/features/quickAdd/acuteMedsApi';

import { SettingSwitch } from './SettingSwitch';

/**
 * The switch for the "did it help?" push sent about 2 hours after an acute
 * dose. On unless the user turns it off.
 */
export function DoseCheckInSetting() {
  return (
    <SettingSwitch
      id="dose-checkin-toggle"
      icon={Pill}
      titleKey="dose_checkin_title"
      descriptionKey="dose_checkin_description"
      errorKey="dose_checkin_error"
      load={fetchDoseCheckInEnabled}
      save={setDoseCheckInEnabled}
    />
  );
}
