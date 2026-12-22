import type { DocumentProps } from '@react-pdf/renderer';
import type { ReactElement } from 'react';
import type { HeadacheCalendar } from './calendarApi';
import type { ClinicianReportLanguage } from '@/services/reports/clinician/config';
import { createElement } from 'react';

export type CalendarPdfOptions = { language: ClinicianReportLanguage; name: string; withNotes: boolean };

/** The calendar as a PDF, rendered in the browser. react-pdf loads on demand. */
export async function renderCalendarPdf(calendar: HeadacheCalendar, options: CalendarPdfOptions): Promise<Blob> {
  const [{ pdf }, { HeadacheCalendarPdf }, { reportTexts }] = await Promise.all([
    import('@react-pdf/renderer'),
    import('./calendarPdf'),
    import('@/services/reports/clinician/reportTexts'),
  ]);
  return pdf(createElement(HeadacheCalendarPdf, {
    calendar,
    texts: reportTexts(options.language),
    name: options.name.trim(),
    withNotes: options.withNotes,
    generatedAtIso: new Date().toISOString(),
  }) as unknown as ReactElement<DocumentProps>).toBlob();
}

export function calendarFilename(month: string, language: ClinicianReportLanguage): string {
  return `${language === 'de' ? 'kopfschmerzkalender' : 'headache-calendar'}-${month}.pdf`;
}
