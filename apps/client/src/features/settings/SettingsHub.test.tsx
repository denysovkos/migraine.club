import en from '@migraine/locales/en.json';
import fr from '@migraine/locales/fr.json';
import uk from '@migraine/locales/uk.json';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';

import { SettingsHub } from './SettingsHub';
import { SETTINGS_GROUPS } from './settingsNav';

describe('SettingsHub', () => {
  it('shows each group with its settings, a hint, and a link', () => {
    render(
      <NextIntlClientProvider locale="en" messages={en}>
        <SettingsHub />
      </NextIntlClientProvider>,
    );

    const health = screen.getByRole('region', { name: 'Health' });

    expect(within(health).getByRole('link', { name: /Medications\s*Acute and preventive medicines/ })).toHaveAttribute('href', '/dashboard/settings/medications');
    expect(screen.getByRole('link', { name: /Baseline setup/ })).toHaveAttribute('href', '/onboarding');
    expect(screen.getAllByRole('link')).toHaveLength(13);
  });

  it.each([['fr', fr], ['uk', uk]])('has every group and hint translated in %s', (_locale, messages) => {
    const settings = (messages as typeof en).Settings;

    for (const group of SETTINGS_GROUPS) {
      expect(settings.groups[group.key]).toBeTruthy();

      for (const item of group.items) {
        expect(settings.hints[item.key]).toBeTruthy();
      }
    }
  });
});
