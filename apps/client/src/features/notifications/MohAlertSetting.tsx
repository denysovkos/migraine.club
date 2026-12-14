'use client';

import { TriangleAlert } from 'lucide-react';

import { fetchMohAlertEnabled, setMohAlertEnabled } from '@/features/quickAdd/acuteMedsApi';

import { SettingSwitch } from './SettingSwitch';

/**
 * The switch for the push sent when acute medication days approach or pass
 * the medication-overuse level. On unless the user turns it off.
 */
export function MohAlertSetting() {
  return (
    <SettingSwitch
      id="moh-alert-toggle"
      icon={TriangleAlert}
      titleKey="moh_alert_title"
      descriptionKey="moh_alert_description"
      errorKey="moh_alert_error"
      load={fetchMohAlertEnabled}
      save={setMohAlertEnabled}
    />
  );
}
