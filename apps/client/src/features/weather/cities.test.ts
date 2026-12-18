import { afterEach, describe, expect, it, vi } from 'vitest';

import { searchCities, toCity } from './cities';

afterEach(() => {
  vi.unstubAllGlobals();
});

const berlin = {
  id: 2950159,
  name: 'Berlin',
  latitude: 52.52437,
  longitude: 13.41053,
  timezone: 'Europe/Berlin',
  country_code: 'DE',
  country: 'Germany',
  admin1: 'State of Berlin',
};

describe('toCity', () => {
  it('builds a label with the country code and rounds coordinates', () => {
    expect(toCity(berlin)).toEqual({
      id: 2950159,
      name: 'Berlin',
      detail: 'State of Berlin, Germany',
      lat: 52.5244,
      lon: 13.4105,
      timezone: 'Europe/Berlin',
      label: 'Berlin, DE',
    });
  });

  it('drops results without a timezone, which we need to save', () => {
    expect(toCity({ ...berlin, timezone: undefined })).toBeNull();
  });

  it('falls back to the bare name without a country code', () => {
    expect(toCity({ ...berlin, country_code: undefined, country: undefined, admin1: undefined })).toMatchObject({
      label: 'Berlin',
      detail: '',
    });
  });
});

describe('searchCities', () => {
  it('skips the request for queries shorter than two characters', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    expect(await searchCities(' B ', 'en')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('queries Open-Meteo in the given language and maps results', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ results: [berlin, { ...berlin, id: 1, timezone: undefined }] })));
    vi.stubGlobal('fetch', fetchMock);

    const cities = await searchCities('Berl', 'de');

    expect(cities.map(c => c.label)).toEqual(['Berlin, DE']);

    const url = new URL(String((fetchMock.mock.calls[0] as unknown[])[0]));

    expect(url.origin + url.pathname).toBe('https://geocoding-api.open-meteo.com/v1/search');
    expect(url.searchParams.get('name')).toBe('Berl');
    expect(url.searchParams.get('language')).toBe('de');
  });

  it('returns an empty list when nothing matches', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ generationtime_ms: 0.1 }))));

    expect(await searchCities('Zzzzz', 'en')).toEqual([]);
  });

  it('throws on a failed response', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 500 })));

    await expect(searchCities('Berlin', 'en')).rejects.toThrow('500');
  });
});
