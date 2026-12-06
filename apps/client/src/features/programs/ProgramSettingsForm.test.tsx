import en from '@migraine/locales/en.json';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ProgramSettingsForm } from './ProgramSettingsForm';

function setup(enabled: boolean) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ enabled, notificationsConfig: {} }))));
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <ProgramSettingsForm />
    </NextIntlClientProvider>,
  );
}

describe('ProgramSettingsForm', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps the switch and reminders, and sends program management to the Programs page', async () => {
    setup(true);

    expect(await screen.findByText('Wind-down reminder')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Your programs/ })).toHaveAttribute('href', '/dashboard/programs');
    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument();
  });

  it('shows only the switch while the module is off', async () => {
    setup(false);

    expect(await screen.findByRole('switch')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Your programs/ })).not.toBeInTheDocument();
    expect(screen.queryByText('Wind-down reminder')).not.toBeInTheDocument();
  });
});
