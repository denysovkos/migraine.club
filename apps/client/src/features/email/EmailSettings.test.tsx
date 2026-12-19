import type { EmailSettings as Settings } from './emailApi';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EmailSettings } from './EmailSettings';

const api = vi.hoisted(() => ({
  fetchEmailSettings: vi.fn<() => Promise<Settings>>(),
  saveEmailSettings: vi.fn(),
  sendTestEmail: vi.fn(),
}));

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, string>) => (values ? `${key}:${Object.values(values).join(',')}` : key),
}));
vi.mock('./emailApi', async importOriginal => ({ ...(await importOriginal<typeof import('./emailApi')>()), ...api }));

const base: Settings = { address: 'me@x.org', configured: true, monthlySummary: false, locale: null, showNumbers: false, suppressed: false, suppressedReason: null };

beforeEach(() => {
  Object.values(api).forEach(fn => fn.mockReset());
});

describe('EmailSettings', () => {
  it('shows the address and subscribes', async () => {
    api.fetchEmailSettings.mockResolvedValue(base);
    api.saveEmailSettings.mockResolvedValue({ ...base, monthlySummary: true });
    render(<EmailSettings />);

    expect(await screen.findByText('address:me@x.org')).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'subscribe' }));

    expect(await screen.findByRole('switch', { name: 'monthly_title' })).toBeChecked();
    expect(api.saveEmailSettings).toHaveBeenCalledWith({ monthlySummary: true, locale: null, showNumbers: false });
    expect(screen.getByRole('switch', { name: 'numbers_title' })).not.toBeChecked();
    expect(screen.getByLabelText('language_label')).toHaveValue('');
  });

  it('changes the language and the numbers, and unsubscribes', async () => {
    const on = { ...base, monthlySummary: true };
    api.fetchEmailSettings.mockResolvedValue(on);
    api.saveEmailSettings.mockImplementation(async input => ({ ...on, ...input }));
    render(<EmailSettings />);

    fireEvent.change(await screen.findByLabelText('language_label'), { target: { value: 'de' } });

    await waitFor(() => expect(screen.getByLabelText('language_label')).toHaveValue('de'));

    fireEvent.click(screen.getByRole('switch', { name: 'numbers_title' }));

    await waitFor(() => expect(screen.getByRole('switch', { name: 'numbers_title' })).toBeChecked());

    expect(api.saveEmailSettings).toHaveBeenLastCalledWith({ monthlySummary: true, locale: 'de', showNumbers: true });

    fireEvent.click(screen.getByRole('switch', { name: 'monthly_title' }));

    expect(await screen.findByRole('button', { name: 'subscribe' })).toBeInTheDocument();
  });

  it('sends a test email and reports the result', async () => {
    api.fetchEmailSettings.mockResolvedValue({ ...base, monthlySummary: true });
    api.sendTestEmail.mockResolvedValueOnce('sent').mockResolvedValueOnce('wait');
    render(<EmailSettings />);

    fireEvent.click(await screen.findByRole('button', { name: 'test_button' }));

    expect(await screen.findByText('test_sent')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'test_button' }));

    expect(await screen.findByText('test_wait')).toBeInTheDocument();
  });

  it('asks for consent when subscribing needs it', async () => {
    const { ConsentRequiredError } = await import('./emailApi');
    api.fetchEmailSettings.mockResolvedValue(base);
    api.saveEmailSettings.mockRejectedValue(new ConsentRequiredError());
    render(<EmailSettings />);

    fireEvent.click(await screen.findByRole('button', { name: 'subscribe' }));

    expect(await screen.findByText('consent_required')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'consent_link' })).toHaveAttribute('href', '/dashboard/settings/privacy');
  });

  it('says why email stopped after a bounce or a complaint', async () => {
    api.fetchEmailSettings.mockResolvedValue({ ...base, suppressed: true, suppressedReason: 'bounced' });
    const { unmount } = render(<EmailSettings />);

    expect(await screen.findByRole('alert')).toHaveTextContent('suppressed');

    unmount();
    api.fetchEmailSettings.mockResolvedValue({ ...base, suppressed: true, suppressedReason: 'complained' });
    render(<EmailSettings />);

    expect(await screen.findByRole('alert')).toHaveTextContent('suppressed_complaint');
  });

  it('cannot subscribe without an address or when email is off', async () => {
    api.fetchEmailSettings.mockResolvedValue({ ...base, address: '', configured: false });
    render(<EmailSettings />);

    expect(await screen.findByText('no_address')).toBeInTheDocument();
    expect(screen.getByText('not_configured')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'subscribe' })).toBeDisabled();
  });

  it('says when the settings cannot be loaded', async () => {
    api.fetchEmailSettings.mockRejectedValue(new Error('boom'));
    render(<EmailSettings />);

    expect(await screen.findByText('load_error')).toBeInTheDocument();
  });
});
