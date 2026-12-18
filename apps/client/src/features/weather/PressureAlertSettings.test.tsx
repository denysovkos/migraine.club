import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, vals?: Record<string, unknown>) =>
    vals ? `${key}:${JSON.stringify(vals)}` : key,
}));

const { PressureAlertSettings } = await import('./PressureAlertSettings');

type Call = { url: string; init?: RequestInit };

function mockApi(initial: unknown, putResponse: { status: number; body: unknown } = { status: 200, body: null }) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (init?.method === 'PUT') {
      const body = putResponse.body ?? { hasLocation: true, ...JSON.parse(String(init.body)) };
      return new Response(JSON.stringify(body), { status: putResponse.status });
    }
    return new Response(JSON.stringify(initial), { status: 200 });
  }));
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const group = () => screen.findByRole('radiogroup', { name: 'settings_label' });
const chip = (value: number | 'off') =>
  screen.getByRole('radio', { name: value === 'off' ? 'option_off' : `chip_hpa:${JSON.stringify({ value })}` });

describe('PressureAlertSettings', () => {
  it('shows the saved threshold checked among Off and the preset values', async () => {
    mockApi({ hasLocation: true, thresholdHpa: 8 });
    render(<PressureAlertSettings />);

    const radios = within(await group()).getAllByRole('radio');

    expect(radios.map(r => r.textContent)).toEqual([
      'option_off',
      ...[3, 5, 8, 10].map(value => `chip_hpa:${JSON.stringify({ value })}`),
    ]);
    expect(chip(8)).toHaveAttribute('aria-checked', 'true');
    expect(chip('off')).toHaveAttribute('aria-checked', 'false');
  });

  it('keeps a non-preset threshold selectable', async () => {
    mockApi({ hasLocation: true, thresholdHpa: 6.5 });
    render(<PressureAlertSettings />);

    await group();

    expect(chip(6.5)).toHaveAttribute('aria-checked', 'true');
  });

  it('saves a new threshold and confirms', async () => {
    const calls = mockApi({ hasLocation: true, thresholdHpa: null });
    render(<PressureAlertSettings />);

    await group();
    await userEvent.click(chip(5));

    expect(await screen.findByRole('status')).toHaveTextContent('settings_saved');
    expect(chip(5)).toHaveAttribute('aria-checked', 'true');

    const put = calls.find(c => c.init?.method === 'PUT')!;

    expect(put.url).toBe('/api/user/pressure-alert');
    expect(JSON.parse(String(put.init!.body))).toEqual({ thresholdHpa: 5 });
  });

  it('sends null when turning alerts off', async () => {
    const calls = mockApi({ hasLocation: true, thresholdHpa: 5 });
    render(<PressureAlertSettings />);

    await group();
    await userEvent.click(chip('off'));

    await screen.findByRole('status');

    expect(JSON.parse(String(calls.find(c => c.init?.method === 'PUT')!.init!.body))).toEqual({ thresholdHpa: null });
  });

  it('shows an error when saving fails', async () => {
    mockApi({ hasLocation: true, thresholdHpa: null }, { status: 400, body: { error: 'x' } });
    render(<PressureAlertSettings />);

    await group();
    await userEvent.click(chip(3));

    expect(await screen.findByRole('alert')).toHaveTextContent('settings_error');
  });

  it('asks for a location first instead of showing the control', async () => {
    mockApi({ hasLocation: false, thresholdHpa: null });
    render(<PressureAlertSettings />);

    expect(await screen.findByText('settings_no_location')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });
});
