import { describe, expect, it } from 'vitest';

import { activeSettingsItem, isSettingsHome, SETTINGS_GROUPS } from './settingsNav';

describe('settingsNav', () => {
  const items = SETTINGS_GROUPS.flatMap(g => g.items);

  it('lists every settings page exactly once', () => {
    expect(new Set(items.map(i => i.key)).size).toBe(items.length);
    expect(new Set(items.map(i => i.href)).size).toBe(items.length);
    expect(items).toHaveLength(13);
  });

  it('has no empty group', () => {
    for (const group of SETTINGS_GROUPS) {
      expect(group.items.length).toBeGreaterThan(0);
    }
  });

  it('knows the settings home, with or without a locale or trailing slash', () => {
    expect(isSettingsHome('/dashboard/settings')).toBe(true);
    expect(isSettingsHome('/fr/dashboard/settings/')).toBe(true);
    expect(isSettingsHome('/dashboard/settings/profile')).toBe(false);
  });

  it('finds the open page', () => {
    expect(activeSettingsItem('/uk/dashboard/settings/location')?.key).toBe('location');
    expect(activeSettingsItem('/dashboard/settings/treatments/42')?.key).toBe('treatments');
    expect(activeSettingsItem('/dashboard/settings')).toBeUndefined();
  });
});
