import messages from '@migraine/locales/en.json';
import { act, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WeatherLine } from './WeatherLine';

function outlook(changes: Array<number | null>, drops: boolean[]) {
  return {
    timezone: 'UTC',
    alertThresholdHpa: null,
    highlightThresholdHpa: 5,
    days: changes.map((c, i) => ({
      date: `2026-12-${String(14 + i).padStart(2, '0')}`,
      pressureHpa: 1010,
      changeHpa: c,
      dropAtOrAboveThreshold: drops[i],
    })),
  };
}

function mockFetch(status: number, body?: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status })));
}

function renderLine() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <WeatherLine />
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WeatherLine', () => {
  it('names the first highlighted fall after today and links to the weather page', async () => {
    // Today's own fall is ignored; 2026-12-16 is a Wednesday.
    mockFetch(200, outlook([-9, -2, -7, -6], [true, false, true, true]));
    renderLine();

    const link = await screen.findByTestId('weather-line');

    expect(link).toHaveTextContent('Pressure falls 7.0 hPa on Wed');
    expect(link).toHaveAttribute('href', '/dashboard/weather');
  });

  it('says pressure holds steady when no day ahead meets the threshold', async () => {
    mockFetch(200, outlook([0, -1, 2, null], [false, false, false, false]));
    renderLine();

    expect(await screen.findByTestId('weather-line')).toHaveTextContent('Pressure looks steady for 3 days');
  });

  it('points to the location settings when no location is saved', async () => {
    mockFetch(404);
    renderLine();

    const link = await screen.findByTestId('weather-line');

    expect(link).toHaveTextContent('Add your location for pressure alerts');
    expect(link).toHaveAttribute('href', '/dashboard/settings/location');
  });

  it('stays hidden when the outlook cannot be loaded', async () => {
    const fetchMock = vi.fn(async () => new Response(null, { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);
    await act(async () => {
      renderLine();
    });

    expect(fetchMock).toHaveBeenCalled();

    expect(screen.queryByTestId('weather-line')).not.toBeInTheDocument();
  });
});
