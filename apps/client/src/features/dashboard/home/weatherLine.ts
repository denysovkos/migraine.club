import type { PressureOutlook } from '@/services/pressure/PressureForecastService';

export type WeatherHeadline
  = | { kind: 'drop'; date: string; changeHpa: number }
    | { kind: 'steady'; days: number };

/**
 * The one thing worth saying about the coming days' pressure: the first day
 * after today whose fall meets the highlight threshold, else that it holds
 * steady over the outlook.
 */
export function weatherHeadline(outlook: PressureOutlook): WeatherHeadline {
  const ahead = outlook.days.slice(1);
  const drop = ahead.find(d => d.dropAtOrAboveThreshold && d.changeHpa !== null);
  if (drop) {
    return { kind: 'drop', date: drop.date, changeHpa: Math.abs(drop.changeHpa!) };
  }
  return { kind: 'steady', days: ahead.length };
}
