import type { SettingsItem } from './settingsNav';
import { useTranslations } from 'next-intl';

/** The label of a settings item (the baseline row borrows the intake wording). */
export function useSettingsLabel() {
  const t = useTranslations('Settings');
  const tIntake = useTranslations('Intake');

  return (item: SettingsItem) => (item.key === 'baseline' ? tIntake('settings_row_label') : t(`nav.${item.key}`));
}
