import type { City } from './cities';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, vals?: Record<string, unknown>) =>
    vals ? `${key}:${JSON.stringify(vals)}` : key,
}));

const LISBON: City = {
  id: 1,
  name: 'Lisbon',
  detail: 'Lisbon, Portugal',
  lat: 38.7167,
  lon: -9.1333,
  timezone: 'Europe/Lisbon',
  label: 'Lisbon, PT',
};

vi.mock('./CityPicker', () => ({
  CityPicker: ({ onPick, disabled }: { onPick: (c: City) => void; disabled?: boolean }) => (
    <button type="button" disabled={disabled} onClick={() => onPick(LISBON)}>pick Lisbon</button>
  ),
}));

const { WeatherSettingsForm } = await import('./WeatherSettingsForm');

type Call = { url: string; init?: RequestInit };

const SAVED = { lat: 52.52, lon: 13.405, locationLabel: 'Berlin, DE', timezone: 'Europe/Berlin', units: 'metric' };

function mockApi(initial: unknown | null, put: { status: number; body?: unknown } = { status: 200 }) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url.startsWith('https://nominatim.openstreetmap.org')) {
      return new Response(JSON.stringify({ address: { city: 'Porto', country_code: 'pt' } }));
    }
    if (init?.method === 'PUT') {
      return new Response(JSON.stringify(put.body ?? JSON.parse(String(init.body))), { status: put.status });
    }
    return initial === null
      ? new Response(JSON.stringify({ code: 'SETTINGS_NOT_FOUND' }), { status: 404 })
      : new Response(JSON.stringify(initial));
  }));
  return calls;
}

const puts = (calls: Call[]) => calls.filter(c => c.init?.method === 'PUT').map(c => JSON.parse(String(c.init!.body)));

async function renderForm(onSuccess = vi.fn()) {
  await act(async () => {
    render(<WeatherSettingsForm onSuccess={onSuccess} />);
  });
  return onSuccess;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WeatherSettingsForm', () => {
  it('shows an empty state when no city is saved yet', async () => {
    mockApi(null);
    await renderForm();

    expect(screen.getByTestId('location-current')).toHaveTextContent('city_none');
  });

  it('shows the saved city with the time zone that comes with it', async () => {
    mockApi(SAVED);
    await renderForm();

    expect(screen.getByTestId('location-current')).toHaveTextContent('Berlin, DE');
    expect(screen.getByTestId('location-current')).toHaveTextContent('city_timezone:{"timezone":"Europe/Berlin"}');
    expect(screen.getByRole('radio', { name: 'units_metric' })).toBeChecked();
  });

  it('saves a picked city straight away, timezone included', async () => {
    const calls = mockApi(SAVED);
    const onSuccess = await renderForm();

    await userEvent.click(screen.getByRole('button', { name: 'pick Lisbon' }));

    expect(await screen.findByRole('status')).toHaveTextContent('saved');
    expect(puts(calls)).toEqual([
      { lat: 38.7167, lon: -9.1333, locationLabel: 'Lisbon, PT', timezone: 'Europe/Lisbon', units: 'metric' },
    ]);
    expect(screen.getByTestId('location-current')).toHaveTextContent('Lisbon, PT');
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('saves a units change for a saved city', async () => {
    const calls = mockApi(SAVED);
    await renderForm();

    await userEvent.click(screen.getByRole('radio', { name: 'units_imperial' }));

    await screen.findByRole('status');

    expect(puts(calls)).toEqual([{ ...SAVED, units: 'imperial' }]);
    expect(screen.getByRole('radio', { name: 'units_imperial' })).toBeChecked();
  });

  it('keeps a units choice without a city and sends it with the first city', async () => {
    const calls = mockApi(null);
    await renderForm();

    await userEvent.click(screen.getByRole('radio', { name: 'units_imperial' }));

    expect(puts(calls)).toEqual([]);

    await userEvent.click(screen.getByRole('button', { name: 'pick Lisbon' }));
    await screen.findByRole('status');

    expect(puts(calls)[0]).toMatchObject({ units: 'imperial' });
  });

  it('shows the server reason when the daily location changes are used up', async () => {
    mockApi(SAVED, { status: 429, body: { error: 'Too many location changes today.' } });
    const onSuccess = await renderForm();

    await userEvent.click(screen.getByRole('button', { name: 'pick Lisbon' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many location changes today.');
    expect(screen.getByTestId('location-current')).toHaveTextContent('Berlin, DE');
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('shows a generic error for other failures', async () => {
    mockApi(SAVED, { status: 500, body: { error: 'boom' } });
    await renderForm();

    await userEvent.click(screen.getByRole('button', { name: 'pick Lisbon' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('error_save');
  });

  it('saves the current position with a reverse-geocoded label', async () => {
    const calls = mockApi(null);
    vi.stubGlobal('navigator', {
      ...navigator,
      geolocation: {
        getCurrentPosition: (ok: PositionCallback) =>
          ok({ coords: { latitude: 41.149612, longitude: -8.610993 } } as GeolocationPosition),
      },
    });
    await renderForm();

    await userEvent.click(screen.getByRole('button', { name: 'use_my_location' }));

    await screen.findByRole('status');

    expect(puts(calls)).toEqual([{
      lat: 41.1496,
      lon: -8.611,
      locationLabel: 'Porto, PT',
      timezone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
      units: 'metric',
    }]);
    // The lookup only learns the area, not the exact position.
    expect(calls.find(c => c.url.includes('nominatim'))!.url).toMatch(/lat=-?\d+\.\d\d&lon=-?\d+\.\d\d&/);
  });

  it('explains a denied location permission', async () => {
    const calls = mockApi(null);
    vi.stubGlobal('navigator', {
      ...navigator,
      geolocation: {
        getCurrentPosition: (_ok: PositionCallback, fail: PositionErrorCallback) =>
          fail({ code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 } as GeolocationPositionError),
      },
    });
    await renderForm();

    await userEvent.click(screen.getByRole('button', { name: 'use_my_location' }));

    expect(screen.getByRole('alert')).toHaveTextContent('error_permission_denied');
    expect(puts(calls)).toEqual([]);
  });

  it('validates hand-typed coordinates before saving them', async () => {
    const calls = mockApi(SAVED);
    await renderForm();

    const lat = screen.getByLabelText('latitude_label');
    fireEvent.change(lat, { target: { value: '95' } });
    await userEvent.click(screen.getByRole('button', { name: 'save_button' }));

    expect(puts(calls)).toEqual([]);

    fireEvent.change(lat, { target: { value: '48.1374' } });
    fireEvent.change(screen.getByLabelText('longitude_label'), { target: { value: '11.5755' } });
    fireEvent.change(screen.getByLabelText('location_name_label'), { target: { value: 'Munich' } });
    await userEvent.click(screen.getByRole('button', { name: 'save_button' }));

    await screen.findByRole('status');

    expect(puts(calls)).toEqual([{ lat: 48.1374, lon: 11.5755, locationLabel: 'Munich', timezone: 'Europe/Berlin', units: 'metric' }]);
  });
});
