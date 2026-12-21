import type { ClinicianReportLanguage } from './config';
import de from '@migraine/locales/clinicianReport/de.json';
import en from '@migraine/locales/clinicianReport/en.json';
import { DateTime } from 'luxon';

const MESSAGES: Record<ClinicianReportLanguage, Record<string, string>> = {
  en: en.ClinicianReport,
  de: de.ClinicianReport,
};

export type ReportTextKey = keyof typeof en.ClinicianReport;

/**
 * The report's words and number formats in one language. The server's HTML
 * preview reads the same files (internal/service/reports/texts.go).
 */
export type ReportTexts = {
  language: ClinicianReportLanguage;
  t: (key: ReportTextKey, values?: Record<string, string | number>) => string;
  /** The label of a stored code, or the code itself when it has none. */
  code: (prefix: 'symptom_' | 'day_' | 'hormone_', code: string) => string;
  /** The label of a generated snapshot key, null for an unknown one. */
  optional: (key: string, values?: Record<string, string | number>) => string | null;
  date: (ymd: string) => string;
  dateTime: (iso: string) => string;
  /** Day and month, for chart labels. */
  shortDate: (ymd: string) => string;
  number: (value: number, digits?: number) => string;
};

export function reportTexts(language: ClinicianReportLanguage | undefined): ReportTexts {
  const lang = language && language in MESSAGES ? language : 'en';
  const messages = MESSAGES[lang];
  const german = lang === 'de';

  const optional = (key: string, values: Record<string, string | number> = {}) => {
    if (!Object.hasOwn(messages, key)) {
      return null;
    }
    return messages[key]!.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''));
  };
  const date = (ymd: string, format: string) => {
    const parsed = DateTime.fromISO(ymd, { zone: 'utc' });
    return parsed.isValid ? parsed.setLocale('en-US').toFormat(format) : ymd;
  };

  return {
    language: lang,
    optional,
    t: (key, values) => optional(key, values) ?? key,
    code: (prefix, code) => optional(prefix + code.toLowerCase()) ?? code,
    date: ymd => (german ? date(ymd, 'dd.MM.yyyy') : ymd),
    dateTime: iso => date(iso, german ? 'dd.MM.yyyy HH:mm' : 'yyyy-LL-dd HH:mm'),
    shortDate: ymd => date(ymd, german ? 'dd.MM.' : 'LLL dd'),
    number: (value, digits) => {
      const text = digits === undefined ? String(value) : value.toFixed(digits);
      return german ? text.replace('.', ',') : text;
    },
  };
}
