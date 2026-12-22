import type { CalendarDay, HeadacheCalendar } from './calendarApi';
import type { ReportTextKey, ReportTexts } from '@/services/reports/clinician/reportTexts';
import { deviceName } from '@/features/deviceTreatments/deviceApi';

/** One printed row: what goes under each column of the calendar. */
export type CalendarRow = {
  day: number;
  weekday: string;
  weekend: boolean;
  /** recorded, empty (nothing was recorded) or future. */
  state: 'recorded' | 'empty' | 'future';
  pain: string;
  severity: string;
  hours: string;
  pulsating: boolean;
  pressing: boolean;
  oneSide: string;
  bothSides: boolean;
  triggers: string;
  aura: boolean;
  nausea: boolean;
  vomiting: boolean;
  noise: boolean;
  light: boolean;
  medicine: string;
  good: string;
  partial: string;
  poor: string;
  remarks: string;
};

/** A, B, … Z, AA, AB, … */
export function letter(index: number): string {
  return (index >= 26 ? letter(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + (index % 26));
}

/** The month's trigger codes in the order they first appear: their number is the index + 1. */
export function triggerLegend(calendar: HeadacheCalendar): string[] {
  return [...new Set(calendar.days.flatMap(d => d.triggers))];
}

const REMARK_LOCATIONS = ['FRONTAL', 'OCCIPITAL'];
const REMARK_TYPES = ['STABBING', 'BURNING'];
const REMARK_SYMPTOMS: Record<string, ReportTextKey> = {
  DIZZINESS: 'cal_remark_dizziness',
  NECK_PAIN: 'cal_remark_neck_pain',
  OTHER: 'cal_remark_other_symptom',
};

function side(locations: string[], texts: ReportTexts): string {
  const left = locations.includes('LEFT');
  const right = locations.includes('RIGHT');
  if (left && right) {
    return texts.t('cal_mark_both');
  }
  if (left) {
    return texts.t('cal_mark_left');
  }
  return right ? texts.t('cal_mark_right') : '';
}

function medicines(day: CalendarDay): string {
  const counts = new Map<string, number>();
  for (const d of day.doses) {
    const label = [letter(d.medicine), d.dose].filter(Boolean).join(' ');
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts].map(([label, n]) => (n > 1 ? `${n}× ${label}` : label)).join(', ');
}

function remarks(day: CalendarDay, texts: ReportTexts): string {
  const known = (codes: string[], allowed: string[]) =>
    codes.filter(c => allowed.includes(c)).map(c => texts.t(`cal_remark_${c.toLowerCase()}` as ReportTextKey));
  return [
    ...day.devices.map((d) => {
      const name = deviceName(() => texts.t('cal_device_nerve_block'), d.kind, d.customName);
      return d.helped ? `${name} (${texts.t(`cal_device_${d.helped}`)})` : name;
    }),
    ...known(day.painLocations, REMARK_LOCATIONS),
    ...known(day.painTypes, REMARK_TYPES),
    ...day.symptoms.filter(s => s in REMARK_SYMPTOMS).map(s => texts.t(REMARK_SYMPTOMS[s]!)),
  ].join(', ');
}

/** A row for every day of the month, days still to come included. */
export function calendarRows(calendar: HeadacheCalendar, texts: ReportTexts): CalendarRow[] {
  const [year, month] = calendar.month.split('-').map(Number) as [number, number];
  const length = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weekdays = texts.t('cal_weekdays').split(',');
  const triggers = triggerLegend(calendar);
  return Array.from({ length }, (_, i) => {
    const d = calendar.days[i];
    const wd = new Date(Date.UTC(year, month - 1, i + 1)).getUTCDay();
    const base = { day: i + 1, weekday: weekdays[wd]!, weekend: wd === 0 || wd === 6 };
    const has = (code: string) => d?.symptoms.includes(code) ?? false;
    const answered = (helped: string) =>
      [...new Set(d?.doses.filter(x => x.helped === helped).map(x => letter(x.medicine)))].join(' ');
    let pain = '';
    if (d?.dayType === 'migraine_day') {
      pain = texts.t('cal_mark_migraine');
    } else if (d?.dayType === 'headache_day') {
      pain = texts.t('cal_mark_headache');
    } else if (d?.dayType === 'headache_free') {
      pain = '–';
    }
    let state: CalendarRow['state'] = 'future';
    if (d) {
      state = d.dayType === null && d.doses.length === 0 && d.devices.length === 0 ? 'empty' : 'recorded';
    }
    return {
      ...base,
      state,
      pain,
      severity: d?.severity ? String(d.severity) : '',
      hours: d?.hours ? texts.number(d.hours) : '',
      pulsating: d?.painTypes.includes('THROBBING') ?? false,
      pressing: d?.painTypes.includes('PRESSURE') ?? false,
      oneSide: d ? side(d.painLocations, texts) : '',
      bothSides: d?.painLocations.includes('WHOLE_HEAD') ?? false,
      triggers: d ? d.triggers.map(c => triggers.indexOf(c) + 1).sort((a, b) => a - b).join(', ') : '',
      aura: has('AURA'),
      nausea: has('NAUSEA'),
      vomiting: has('VOMITING'),
      noise: has('PHONOPHOBIA'),
      light: has('PHOTOPHOBIA'),
      medicine: d ? medicines(d) : '',
      good: answered('yes'),
      partial: answered('partly'),
      poor: answered('no'),
      remarks: d ? remarks(d, texts) : '',
    };
  });
}
