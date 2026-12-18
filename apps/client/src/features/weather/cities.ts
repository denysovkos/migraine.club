/** A place returned by city search, ready to save as the user's location. */
export type City = {
  id: number;
  name: string;
  /** Region and country, for telling same-named places apart. */
  detail: string;
  lat: number;
  lon: number;
  timezone: string;
  /** "Berlin, DE": what we store as the location label. */
  label: string;
};

type GeocodingResult = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  country_code?: string;
  country?: string;
  admin1?: string;
};

const ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search';

/** Shortest query worth sending. Open-Meteo answers nothing useful below this. */
export const MIN_QUERY_LENGTH = 2;

/** Round to 4 decimals (about 11 m), the precision the manual form uses. */
function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function toCity(r: GeocodingResult): City | null {
  if (!r.timezone || !Number.isFinite(r.latitude) || !Number.isFinite(r.longitude)) {
    return null;
  }
  const cc = r.country_code?.toUpperCase() ?? '';
  return {
    id: r.id,
    name: r.name,
    detail: [r.admin1, r.country].filter(Boolean).join(', '),
    lat: round4(r.latitude),
    lon: round4(r.longitude),
    timezone: r.timezone,
    label: cc ? `${r.name}, ${cc}` : r.name,
  };
}

/**
 * Search cities by name through Open-Meteo's free geocoding API. The query
 * leaves the browser, but it is only what the user typed, never their id.
 */
export async function searchCities(query: string, language: string, signal?: AbortSignal): Promise<City[]> {
  const q = query.trim();
  if (q.length < MIN_QUERY_LENGTH) {
    return [];
  }
  const params = new URLSearchParams({ name: q, count: '6', language, format: 'json' });
  const res = await fetch(`${ENDPOINT}?${params}`, { signal });
  if (!res.ok) {
    throw new Error(`city search failed: ${res.status}`);
  }
  const data = (await res.json()) as { results?: GeocodingResult[] };
  return (data.results ?? []).map(toCity).filter((c): c is City => c !== null);
}
