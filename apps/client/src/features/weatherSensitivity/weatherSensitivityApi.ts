export type Verdict = 'not_enough_data' | 'more_on_swing_days' | 'fewer_on_swing_days' | 'no_clear_difference';

export type SensitivityGroup = { days: number; attackDays: number; rate: number | null };

export type WeatherSensitivity = {
  swingHpa: number;
  daysWithWeather: number;
  swing: SensitivityGroup;
  stable: SensitivityGroup;
  pValue: number | null;
  verdict: Verdict;
  minimums: { daysWithWeather: number; daysPerGroup: number; attackDays: number };
};

const VERDICTS: Verdict[] = ['not_enough_data', 'more_on_swing_days', 'fewer_on_swing_days', 'no_clear_difference'];

const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

function group(v: unknown): SensitivityGroup {
  const g = (v ?? {}) as Record<string, unknown>;
  return { days: num(g.days), attackDays: num(g.attackDays), rate: typeof g.rate === 'number' ? g.rate : null };
}

export function parseSensitivity(v: unknown): WeatherSensitivity | null {
  if (!v || typeof v !== 'object') {
    return null;
  }
  const d = v as Record<string, unknown>;
  if (!VERDICTS.includes(d.verdict as Verdict)) {
    return null;
  }
  const m = (d.minimums ?? {}) as Record<string, unknown>;
  return {
    swingHpa: num(d.swingHpa, 6),
    daysWithWeather: num(d.daysWithWeather),
    swing: group(d.swing),
    stable: group(d.stable),
    pValue: typeof d.pValue === 'number' ? d.pValue : null,
    verdict: d.verdict as Verdict,
    minimums: { daysWithWeather: num(m.daysWithWeather, 30), daysPerGroup: num(m.daysPerGroup, 5), attackDays: num(m.attackDays, 5) },
  };
}

/** The comparison; null when it cannot be read. */
export async function fetchWeatherSensitivity(init?: { signal?: AbortSignal }): Promise<WeatherSensitivity | null> {
  try {
    const res = await fetch('/api/weather-sensitivity', { signal: init?.signal });
    return res.ok ? parseSensitivity(await res.json()) : null;
  } catch {
    return null;
  }
}
