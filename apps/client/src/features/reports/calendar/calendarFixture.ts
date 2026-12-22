import type { CalendarDay, HeadacheCalendar } from './calendarApi';

const free: Omit<CalendarDay, 'date'> = {
  dayType: 'headache_free',
  severity: null,
  hours: null,
  painTypes: [],
  painLocations: [],
  symptoms: [],
  triggers: [],
  doses: [],
  devices: [],
  notes: [],
};

const changes: Record<number, Partial<CalendarDay>> = {
  3: {
    dayType: 'migraine_day',
    severity: 4,
    hours: 14.5,
    painTypes: ['THROBBING', 'STABBING'],
    painLocations: ['LEFT', 'FRONTAL'],
    symptoms: ['NAUSEA', 'AURA', 'PHOTOPHOBIA', 'NECK_PAIN'],
    triggers: ['STRESS', 'WEATHER'],
    doses: [{ medicine: 0, dose: '50 mg', helped: 'partly' }, { medicine: 0, dose: '50 mg', helped: null }, { medicine: 1, dose: '', helped: 'yes' }],
    devices: [{ kind: 'cefaly', customName: null, helped: 'partly' }, { kind: 'nerve_block', customName: null, helped: null }],
    notes: ['Погана ніч'],
  },
  11: {
    dayType: 'headache_day',
    severity: 2,
    hours: 3,
    painTypes: ['PRESSURE'],
    painLocations: ['WHOLE_HEAD'],
    symptoms: ['VOMITING', 'PHONOPHOBIA'],
    triggers: ['WEATHER', 'SLEEP_ISSUE'],
  },
  20: { dayType: null },
  21: { dayType: null, doses: [{ medicine: 1, dose: '', helped: 'no' }] },
};

/** February 2026: a migraine day, a headache day and two days without an entry. */
export const calendarFixture: HeadacheCalendar = {
  month: '2026-02',
  timezone: 'Europe/Berlin',
  complete: true,
  days: Array.from({ length: 28 }, (_, i) => ({ ...free, date: `2026-02-${String(i + 1).padStart(2, '0')}`, ...changes[i + 1] })),
  medicines: ['Sumatriptan', 'Цитрамон'],
  preventives: [{ name: 'Topiramat', dose: '50 mg', startDate: '2026-01-05', stoppedOn: '2026-02-12' }],
  totals: { headacheDays: 2, migraineDays: 1, medicationDays: 2, recordedDays: 26, totalDays: 28 },
};
