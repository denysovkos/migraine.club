import type { LucideIcon } from 'lucide-react';
import { Bell, CalendarDays, CircleHelp, ClipboardCheck, LayoutGrid, ListChecks, MapPin, Pill, Shield, ShieldAlert, Sparkles, Stethoscope, User, UserCircle } from 'lucide-react';

export type SettingsItemKey
  = | 'profile'
    | 'account'
    | 'baseline'
    | 'medications'
    | 'treatments'
    | 'action_plan'
    | 'cycle'
    | 'programs'
    | 'modules'
    | 'location'
    | 'notifications'
    | 'privacy'
    | 'doctor_verification'
    | 'help_faq';

export type SettingsItem = { key: SettingsItemKey; href: string; icon: LucideIcon };

export type SettingsGroup = {
  key: 'you' | 'health' | 'tracking' | 'privacy' | 'support';
  items: SettingsItem[];
};

export const SETTINGS_HOME = '/dashboard/settings';

/**
 * Every settings page, grouped by what a person is trying to do. The hub
 * (settings home) and the desktop sidebar both render from this list.
 */
export const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    key: 'you',
    items: [
      { key: 'profile', href: '/dashboard/settings/profile', icon: UserCircle },
      { key: 'account', href: '/dashboard/settings/account', icon: User },
      { key: 'baseline', href: '/onboarding', icon: ClipboardCheck },
    ],
  },
  {
    key: 'health',
    items: [
      { key: 'medications', href: '/dashboard/settings/medications', icon: Pill },
      { key: 'treatments', href: '/dashboard/settings/treatments', icon: Sparkles },
      { key: 'action_plan', href: '/dashboard/settings/action-plan', icon: ShieldAlert },
      { key: 'cycle', href: '/dashboard/settings/cycle', icon: CalendarDays },
    ],
  },
  {
    key: 'tracking',
    items: [
      { key: 'notifications', href: '/dashboard/settings/notifications', icon: Bell },
      { key: 'location', href: '/dashboard/settings/location', icon: MapPin },
      { key: 'programs', href: '/dashboard/settings/programs', icon: ListChecks },
      { key: 'modules', href: '/dashboard/settings/modules', icon: LayoutGrid },
    ],
  },
  {
    key: 'privacy',
    items: [
      { key: 'privacy', href: '/dashboard/settings/privacy', icon: Shield },
      { key: 'doctor_verification', href: '/dashboard/settings/doctor-verification', icon: Stethoscope },
    ],
  },
  {
    key: 'support',
    items: [
      { key: 'help_faq', href: '/dashboard/settings/help', icon: CircleHelp },
    ],
  },
];

/** True on the settings home itself (with or without a locale prefix). */
export function isSettingsHome(pathname: string) {
  return /\/dashboard\/settings\/?$/.test(pathname);
}

/** The item whose page is open, if any. */
export function activeSettingsItem(pathname: string): SettingsItem | undefined {
  return SETTINGS_GROUPS.flatMap(g => g.items).find(item => pathname.includes(item.href));
}
