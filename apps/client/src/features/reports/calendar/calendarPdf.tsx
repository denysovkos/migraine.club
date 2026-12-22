import type { HeadacheCalendar } from './calendarApi';
import type { CalendarRow } from './calendarRows';
import type { ReportTextKey, ReportTexts } from '@/services/reports/clinician/reportTexts';
import { Document, Font, Page, StyleSheet, Text, View } from '@react-pdf/renderer';

import { PdfBrandFooter, PdfLogoMark } from '@/services/reports/clinician/pdfBrand';
import { PDF_COLORS, PDF_PAGE_X, SITE_LABEL } from '@/services/reports/clinician/pdfTheme';
import { monthLabel } from '../evidence/evidenceFormat';
import { calendarFonts } from './calendarFonts';
import { calendarRows, letter, triggerLegend } from './calendarRows';

const FAMILY = 'Inter';
Font.register({ family: FAMILY, fonts: [{ src: calendarFonts.regular }, { src: calendarFonts.bold, fontWeight: 'bold' }] });

const HEAD_HEIGHT = 74;
const ROW_HEIGHT = 12.6;
const RULE = `0.5 solid ${PDF_COLORS.line}`;

const styles = StyleSheet.create({
  page: { fontFamily: FAMILY, fontSize: 7, color: PDF_COLORS.ink, backgroundColor: PDF_COLORS.paper, paddingTop: 20, paddingBottom: 40, paddingHorizontal: PDF_PAGE_X },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  title: { fontSize: 15, fontWeight: 'bold' },
  site: { fontSize: 7, color: PDF_COLORS.faint, marginTop: 1 },
  fields: { flexGrow: 1, flexDirection: 'row', justifyContent: 'flex-end', gap: 24 },
  fieldLabel: { fontSize: 6.5, color: PDF_COLORS.muted },
  fieldValue: { fontSize: 10, fontWeight: 'bold', marginTop: 1, minWidth: 90, minHeight: 13 },
  body: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  panel: { width: 148, gap: 9 },
  panelTitle: { fontSize: 7.5, fontWeight: 'bold', color: PDF_COLORS.action, marginBottom: 3 },
  line: { flexDirection: 'row', marginBottom: 2 },
  lineKey: { width: 16, fontWeight: 'bold' },
  lineText: { flexGrow: 1, flexBasis: 0, fontSize: 7, lineHeight: 1.3 },
  total: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
  muted: { fontSize: 7, color: PDF_COLORS.muted, lineHeight: 1.35, marginBottom: 1.5 },
  table: { flexGrow: 1, flexBasis: 0, borderTop: RULE, borderLeft: RULE },
  head: { flexDirection: 'row', height: HEAD_HEIGHT, backgroundColor: PDF_COLORS.tint, color: PDF_COLORS.action, borderBottom: RULE },
  headCell: { borderRight: RULE, height: HEAD_HEIGHT },
  headFlat: { borderRight: RULE, height: HEAD_HEIGHT, justifyContent: 'flex-end', paddingHorizontal: 3, paddingBottom: 4, fontWeight: 'bold', fontSize: 6.5 },
  rotated: { position: 'absolute', width: HEAD_HEIGHT - 8, top: HEAD_HEIGHT / 2 - 4, height: 8, transform: 'rotate(-90deg)', fontSize: 6.5, fontWeight: 'bold' },
  row: { flexDirection: 'row', minHeight: ROW_HEIGHT, borderBottom: RULE },
  empty: { backgroundColor: '#ECEBE6' },
  weekend: { backgroundColor: PDF_COLORS.canvas },
  cell: { borderRight: RULE, paddingVertical: 1.8, textAlign: 'center' },
  text: { borderRight: RULE, paddingVertical: 1.8, paddingHorizontal: 3 },
  longRemarks: { fontSize: 5.8, paddingVertical: 0.6, lineHeight: 1 },
  remarks: { borderRight: RULE, paddingVertical: 1.8, paddingHorizontal: 3, flexGrow: 1, flexBasis: 0 },
  bold: { fontWeight: 'bold' },
  notesTitle: { fontSize: 11, fontWeight: 'bold', marginBottom: 8 },
  note: { flexDirection: 'row', marginBottom: 5 },
  noteDate: { width: 70, fontSize: 8.5, lineHeight: 1.4, fontWeight: 'bold' },
  noteText: { flexGrow: 1, flexBasis: 0, fontSize: 8.5, lineHeight: 1.4 },
});

const x = (on: boolean) => (on ? 'x' : '');

/** The narrow columns, in the order German headache calendars use. */
const COLUMNS: { key: ReportTextKey; width: number; value: (r: CalendarRow) => string; flat?: boolean; bold?: boolean }[] = [
  { key: 'cal_col_day', width: 27, value: r => `${r.day} ${r.weekday}`, bold: true, flat: true },
  { key: 'cal_col_pain', width: 17, value: r => r.pain, bold: true },
  { key: 'cal_col_severity', width: 17, value: r => r.severity },
  { key: 'cal_col_hours', width: 23, value: r => r.hours },
  { key: 'cal_col_pulsating', width: 16, value: r => x(r.pulsating) },
  { key: 'cal_col_pressing', width: 16, value: r => x(r.pressing) },
  { key: 'cal_col_one_side', width: 21, value: r => r.oneSide },
  { key: 'cal_col_both_sides', width: 16, value: r => x(r.bothSides) },
  { key: 'cal_col_triggers', width: 38, value: r => r.triggers, flat: true },
  { key: 'cal_col_aura', width: 16, value: r => x(r.aura) },
  { key: 'cal_col_nausea', width: 16, value: r => x(r.nausea) },
  { key: 'cal_col_vomiting', width: 16, value: r => x(r.vomiting) },
  { key: 'cal_col_noise', width: 16, value: r => x(r.noise) },
  { key: 'cal_col_light', width: 16, value: r => x(r.light) },
];
const EFFECT: { key: ReportTextKey; value: (r: CalendarRow) => string }[] = [
  { key: 'cal_col_good', value: r => r.good },
  { key: 'cal_col_partial', value: r => r.partial },
  { key: 'cal_col_poor', value: r => r.poor },
];
/** Remarks longer than this are set smaller, so a full month still fits one page. */
const LONG_REMARK = 40;
const MEDICINE_WIDTH = 100;
const EFFECT_WIDTH = 23;

function RotatedHead({ label, width }: { label: string; width: number }) {
  return (
    <View style={[styles.headCell, { width }]}>
      <Text style={[styles.rotated, { left: (width - (HEAD_HEIGHT - 8)) / 2 }]}>{label}</Text>
    </View>
  );
}

function TableHead({ texts }: { texts: ReportTexts }) {
  return (
    <View style={styles.head} fixed>
      {COLUMNS.map(c => (c.flat
        ? <View key={c.key} style={[styles.headFlat, { width: c.width }]}><Text>{texts.t(c.key)}</Text></View>
        : <RotatedHead key={c.key} width={c.width} label={texts.t(c.key)} />))}
      <View style={[styles.headFlat, { width: MEDICINE_WIDTH }]}><Text>{texts.t('cal_col_medicine')}</Text></View>
      {EFFECT.map(c => <RotatedHead key={c.key} width={EFFECT_WIDTH} label={`${texts.t('cal_col_effect')}: ${texts.t(c.key)}`} />)}
      <View style={[styles.headFlat, { flexGrow: 1, flexBasis: 0 }]}><Text>{texts.t('cal_col_remarks')}</Text></View>
    </View>
  );
}

function Row({ row }: { row: CalendarRow }) {
  let tone = {};
  if (row.state === 'empty') {
    tone = styles.empty;
  } else if (row.weekend) {
    tone = styles.weekend;
  }
  return (
    <View style={[styles.row, tone]} wrap={false}>
      {COLUMNS.map(c => (
        <Text key={c.key} style={[styles.cell, { width: c.width }, c.bold ? styles.bold : {}]}>{c.value(row)}</Text>
      ))}
      <Text style={[styles.text, { width: MEDICINE_WIDTH }]}>{row.medicine}</Text>
      {EFFECT.map(c => <Text key={c.key} style={[styles.cell, { width: EFFECT_WIDTH }]}>{c.value(row)}</Text>)}
      <Text style={[styles.remarks, row.remarks.length > LONG_REMARK ? styles.longRemarks : {}]}>{row.remarks}</Text>
    </View>
  );
}

function Panel({ calendar, texts }: { calendar: HeadacheCalendar; texts: ReportTexts }) {
  const { totals } = calendar;
  const triggers = triggerLegend(calendar);
  const total = (key: ReportTextKey, value: string | number) => (
    <View style={styles.total}>
      <Text>{texts.t(key)}</Text>
      <Text style={styles.bold}>{value}</Text>
    </View>
  );
  return (
    <View style={styles.panel}>
      <View>
        <Text style={styles.panelTitle}>{texts.t('cal_totals')}</Text>
        {total('cal_total_headache', totals.headacheDays)}
        {total('cal_total_migraine', totals.migraineDays)}
        {total('cal_total_medication', totals.medicationDays)}
        {total('cal_total_recorded', texts.t('cal_recorded_of', { recorded: totals.recordedDays, total: totals.totalDays }))}
        {!calendar.complete && <Text style={styles.muted}>{texts.t('cal_partial')}</Text>}
      </View>
      <View>
        <Text style={styles.panelTitle}>{texts.t('cal_medicines')}</Text>
        {calendar.medicines.map((name, i) => (
          <View key={name} style={styles.line}>
            <Text style={styles.lineKey}>{letter(i)}</Text>
            <Text style={styles.lineText}>{name}</Text>
          </View>
        ))}
        {calendar.medicines.length === 0 && <Text style={styles.muted}>{texts.t('cal_none')}</Text>}
      </View>
      <View>
        <Text style={styles.panelTitle}>{texts.t('cal_preventives')}</Text>
        {calendar.preventives.map(p => (
          <Text key={`${p.name}-${p.startDate}`} style={[styles.lineText, { flexBasis: 'auto', marginBottom: 2 }]}>
            {[
              [p.name, p.dose].filter(Boolean).join(' '),
              texts.t('cal_since', { date: texts.date(p.startDate) }),
              p.stoppedOn ? texts.t('cal_until', { date: texts.date(p.stoppedOn) }) : null,
            ].filter(Boolean).join(', ')}
          </Text>
        ))}
        {calendar.preventives.length === 0 && <Text style={styles.muted}>{texts.t('cal_none')}</Text>}
      </View>
      {triggers.length > 0 && (
        <View>
          <Text style={styles.panelTitle}>{texts.t('cal_triggers')}</Text>
          {triggers.map((code, i) => (
            <View key={code} style={styles.line}>
              <Text style={styles.lineKey}>{i + 1}</Text>
              <Text style={styles.lineText}>{texts.optional(`cal_trigger_${code.toLowerCase()}`) ?? code}</Text>
            </View>
          ))}
        </View>
      )}
      <View>
        <Text style={styles.panelTitle}>{texts.t('cal_legend')}</Text>
        {(['cal_legend_pain', 'cal_legend_free', 'cal_legend_empty', 'cal_legend_side', 'cal_legend_severity', 'cal_legend_effect'] as const)
          .map(key => <Text key={key} style={styles.muted}>{texts.t(key)}</Text>)}
      </View>
      <Text style={styles.muted}>{texts.t('cal_note')}</Text>
    </View>
  );
}

/** One month on one landscape page, and the user's own notes on a second page if they asked for them. */
export function HeadacheCalendarPdf({ calendar, texts, name, withNotes, generatedAtIso }: {
  calendar: HeadacheCalendar;
  texts: ReportTexts;
  name: string;
  withNotes: boolean;
  generatedAtIso: string;
}) {
  const month = monthLabel(calendar.month, texts.language);
  const noted = withNotes ? calendar.days.filter(d => d.notes.length > 0) : [];
  return (
    <Document title={`${texts.t('cal_title')} ${month}`} language={texts.language}>
      <Page size="A4" orientation="landscape" style={styles.page}>
        <View style={styles.header}>
          <PdfLogoMark />
          <View>
            <Text style={styles.title}>{texts.t('cal_title')}</Text>
            <Text style={styles.site}>{SITE_LABEL}</Text>
          </View>
          <View style={styles.fields}>
            <View>
              <Text style={styles.fieldLabel}>{texts.t('cal_name')}</Text>
              <Text style={[styles.fieldValue, name ? {} : { borderBottom: RULE }]}>{name}</Text>
            </View>
            <View>
              <Text style={styles.fieldLabel}>{texts.t('cal_month')}</Text>
              <Text style={styles.fieldValue}>{month}</Text>
            </View>
          </View>
        </View>
        <View style={styles.body}>
          <Panel calendar={calendar} texts={texts} />
          <View style={styles.table}>
            <TableHead texts={texts} />
            {calendarRows(calendar, texts).map(row => <Row key={row.day} row={row} />)}
          </View>
        </View>
        <PdfBrandFooter generatedAtIso={generatedAtIso} texts={texts} />
      </Page>
      {noted.length > 0 && (
        <Page size="A4" orientation="landscape" style={styles.page}>
          <Text style={styles.notesTitle}>{`${texts.t('cal_notes_title')}, ${month}`}</Text>
          {noted.map(d => (
            <View key={d.date} style={styles.note} wrap={false}>
              <Text style={styles.noteDate}>{texts.date(d.date)}</Text>
              <Text style={styles.noteText}>{d.notes.join('\n')}</Text>
            </View>
          ))}
          <PdfBrandFooter generatedAtIso={generatedAtIso} texts={texts} />
        </Page>
      )}
    </Document>
  );
}
