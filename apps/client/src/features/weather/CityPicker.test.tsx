import type { City } from './cities';
import { act, fireEvent, render, screen } from '@testing-library/react';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => 'de',
}));

const searchCities = vi.fn<(q: string, lang: string, signal?: AbortSignal) => Promise<City[]>>();
vi.mock('./cities', async (orig) => {
  const actual = await orig<typeof import('./cities')>();
  return { ...actual, searchCities: (...args: Parameters<typeof searchCities>) => searchCities(...args) };
});

const { CityPicker } = await import('./CityPicker');

const city = (id: number, name: string, cc: string): City => ({
  id,
  name,
  detail: cc,
  lat: 1,
  lon: 2,
  timezone: 'Europe/Berlin',
  label: `${name}, ${cc}`,
});

const BERLIN = city(1, 'Berlin', 'DE');
const BERLIN_NH = city(2, 'Berlin', 'US');

beforeEach(() => {
  vi.useFakeTimers();
  searchCities.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

async function type(value: string) {
  fireEvent.change(screen.getByRole('combobox'), { target: { value } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(350);
  });
}

describe('CityPicker', () => {
  it('waits for two characters, then searches in the UI language after a pause', async () => {
    searchCities.mockResolvedValue([BERLIN]);
    render(<CityPicker onPick={vi.fn()} />);

    await type('B');

    expect(searchCities).not.toHaveBeenCalled();

    await type('Be');

    expect(searchCities).toHaveBeenCalledTimes(1);
    expect(searchCities.mock.calls[0]!.slice(0, 2)).toEqual(['Be', 'de']);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });

  it('debounces fast typing into one request', async () => {
    searchCities.mockResolvedValue([BERLIN]);
    render(<CityPicker onPick={vi.fn()} />);

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Ber' } });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Berl' } });
    await type('Berli');

    expect(searchCities).toHaveBeenCalledTimes(1);
    expect(searchCities.mock.calls[0]![0]).toBe('Berli');
  });

  it('picks a result by click and clears the field', async () => {
    searchCities.mockResolvedValue([BERLIN, BERLIN_NH]);
    const onPick = vi.fn();
    render(<CityPicker onPick={onPick} />);

    await type('Berlin');
    const options = screen.getAllByRole('option');

    expect(options).toHaveLength(2);

    fireEvent.mouseDown(options[1]!);

    expect(onPick).toHaveBeenCalledWith(BERLIN_NH);
    expect(screen.getByRole('combobox')).toHaveValue('');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('supports arrow keys and Enter', async () => {
    searchCities.mockResolvedValue([BERLIN, BERLIN_NH]);
    const onPick = vi.fn();
    render(<CityPicker onPick={onPick} />);

    await type('Berlin');
    const input = screen.getByRole('combobox');

    expect(screen.getAllByRole('option')[0]).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(input, { key: 'ArrowDown' });

    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true');
    expect(input).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[1]!.id);

    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onPick).toHaveBeenCalledWith(BERLIN_NH);
  });

  it('says so when nothing matches', async () => {
    searchCities.mockResolvedValue([]);
    render(<CityPicker onPick={vi.fn()} />);

    await type('Zzzz');

    expect(screen.getByText('city_no_results')).toBeInTheDocument();
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('shows an alert when the search service fails', async () => {
    searchCities.mockRejectedValue(new Error('down'));
    render(<CityPicker onPick={vi.fn()} />);

    await type('Berlin');

    expect(screen.getByRole('alert')).toHaveTextContent('city_search_error');
  });
});
