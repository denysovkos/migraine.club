'use client';

import { Eye } from 'lucide-react';

import { fetchProdromeFollowUpEnabled, setProdromeFollowUpEnabled } from '@/features/prodrome/prodromeApi';

import { SettingSwitch } from './SettingSwitch';

/**
 * The switch for the "did the attack come?" push sent a day after logged
 * warning signs. On unless the user turns it off.
 */
export function ProdromeFollowUpSetting() {
  return (
    <SettingSwitch
      id="prodrome-follow-up-toggle"
      icon={Eye}
      titleKey="prodrome_title"
      descriptionKey="prodrome_description"
      errorKey="prodrome_error"
      load={fetchProdromeFollowUpEnabled}
      save={setProdromeFollowUpEnabled}
    />
  );
}
