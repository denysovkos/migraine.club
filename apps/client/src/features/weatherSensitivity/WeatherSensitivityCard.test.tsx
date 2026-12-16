import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}(${Object.values(values).join(',')})` : key,
}));

const { WeatherSensitivityCard } = await import('./WeatherSensitivityCard');

const body = (over: object) => ({
  windowDays: 365,
  swingHpa: 6,
  daysWithWeather: 61,
  swing: { days: 21, attackDays: 11, rate: 0.524, ci: { low: 0.3, high: 0.7 } },
  stable: { days: 40, attackDays: 1, rate: 0.025, ci: { low: 0, high: 0.1 } },
  pValue: 0.0001,
  verdict: 'more_on_swing_days',
  minimums: { daysWithWeather: 30, daysPerGroup: 5, attackDays: 5 },
  ...over,
});

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

describe('WeatherSensitivityCard', () => {
  it('compares swing days with calmer days', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(body({}))));
    render(<WeatherSensitivityCard />);

    const card = await screen.findByTestId('weather-sensitivity');

    expect(card).toHaveTextContent('verdict_more_on_swing_days');
    expect(card).toHaveTextContent('swing_label(6)');
    expect(card).toHaveTextContent('52%');
    expect(card).toHaveTextContent('tile_detail(11,21)');
    expect(card).toHaveTextContent('3%');
    expect(card).toHaveTextContent('disclaimer');
  });

  it('explains what is missing when there is not enough data', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify(body({
      verdict: 'not_enough_data',
      daysWithWeather: 12,
      pValue: null,
      swing: { days: 3, attackDays: 0, rate: 0 },
    }))));
    render(<WeatherSensitivityCard />);

    const card = await screen.findByTestId('weather-sensitivity');

    expect(card).toHaveTextContent('not_enough_data(12,30)');
    expect(card).not.toHaveTextContent('verdict_');
    expect(screen.getByRole('link', { name: 'set_location' })).toHaveAttribute('href', '/dashboard/weather-settings');
  });

  it('stays hidden when the comparison cannot be read', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 500 }));
    const first = render(<WeatherSensitivityCard />);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    expect(screen.queryByTestId('weather-sensitivity')).not.toBeInTheDocument();

    first.unmount();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ verdict: 'bogus' })));
    render(<WeatherSensitivityCard />);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    expect(screen.queryByTestId('weather-sensitivity')).not.toBeInTheDocument();
  });
});
