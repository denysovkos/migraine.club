import type { ReactNode } from 'react';
import type { ClinicianAttackRow, ClinicianReportModel } from '@/services/reports/clinician/model';
import type { ReportTexts } from '@/services/reports/clinician/reportTexts';
import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
} from '@react-pdf/renderer';

import { AppointmentPrepPdfDocument } from '@/services/reports/clinician/appointmentPrepPdf';
import { PdfBrandFooter, PdfBrandHeader } from '@/services/reports/clinician/pdfBrand';
import { PDF_FONT } from '@/services/reports/clinician/pdfFonts';
import { PDF_COLORS, PDF_PAGE_BOTTOM, PDF_PAGE_TOP, PDF_PAGE_X } from '@/services/reports/clinician/pdfTheme';
import { reportTexts } from '@/services/reports/clinician/reportTexts';

const styles = StyleSheet.create({
  page: {
    paddingTop: PDF_PAGE_TOP,
    paddingBottom: PDF_PAGE_BOTTOM,
    paddingHorizontal: PDF_PAGE_X,
    fontSize: 9.5,
    fontFamily: PDF_FONT,
    color: PDF_COLORS.ink,
    backgroundColor: PDF_COLORS.paper,
  },
  header: { fontSize: 18, marginBottom: 3, fontWeight: 'bold', color: PDF_COLORS.ink },
  subheader: { fontSize: 10, marginBottom: 14, color: PDF_COLORS.muted },
  sectionTitle: {
    fontSize: 8,
    marginTop: 6,
    marginBottom: 6,
    fontWeight: 'bold',
    color: PDF_COLORS.action,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  row: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  box: {
    backgroundColor: PDF_COLORS.canvas,
    border: `1 solid ${PDF_COLORS.line}`,
    borderRadius: 6,
    padding: 8,
    flexGrow: 1,
    flexBasis: 0,
  },
  label: { fontSize: 7.5, color: PDF_COLORS.muted, textTransform: 'uppercase', letterSpacing: 0.5 },
  value: { fontSize: 12, marginTop: 3, fontWeight: 'bold', color: PDF_COLORS.ink },
  table: { border: `1 solid ${PDF_COLORS.line}`, borderRadius: 4, marginTop: 4 },
  tr: { flexDirection: 'row', borderBottom: `1 solid ${PDF_COLORS.line}` },
  thead: { flexDirection: 'row', backgroundColor: PDF_COLORS.tint, borderBottom: `1 solid ${PDF_COLORS.line}` },
  th: { paddingVertical: 5, paddingHorizontal: 5, fontSize: 7, fontWeight: 'bold', color: PDF_COLORS.action },
  td: { paddingVertical: 4, paddingHorizontal: 5, fontSize: 7.5, lineHeight: 1.15 },
  paragraph: { fontSize: 9.5, marginBottom: 6, lineHeight: 1.45 },
  note: { marginTop: 8, fontSize: 7.5, lineHeight: 1.45, color: PDF_COLORS.muted },
  listItem: { fontSize: 9.5, marginBottom: 4, lineHeight: 1.4 },
  metaRow: { flexDirection: 'row', marginBottom: 6 },
  metaLabel: { width: 90, color: PDF_COLORS.muted },
  metaValue: { flexGrow: 1, flexBasis: 0, fontWeight: 'bold' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  barLabel: { width: 72, fontSize: 8, color: PDF_COLORS.muted },
  barTrack: { flexGrow: 1, flexBasis: 0, height: 8, borderRadius: 4, backgroundColor: PDF_COLORS.canvas },
  bar: { height: 8, borderRadius: 4, backgroundColor: PDF_COLORS.action },
  barCount: { width: 26, fontSize: 8, textAlign: 'right' },
});

/** Every page of the clinician export: brand header, title, body, footer. */
function ReportPage({
  title,
  subtitle,
  generatedAtIso,
  texts,
  children,
}: {
  title: string;
  subtitle?: string;
  generatedAtIso: string;
  texts: ReportTexts;
  children?: ReactNode;
}) {
  return (
    <Page size="A4" style={styles.page}>
      <PdfBrandHeader label={texts.t('export_label')} />
      <Text style={styles.header}>{title}</Text>
      {subtitle ? <Text style={styles.subheader}>{subtitle}</Text> : <View style={{ marginBottom: 11 }} />}
      {children}
      <PdfBrandFooter generatedAtIso={generatedAtIso} texts={texts} />
    </Page>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaRow}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

export function CoverPage({ model }: { model: ClinicianReportModel }) {
  const texts = reportTexts(model.language);
  const { t } = texts;
  return (
    <ReportPage title={model.title} subtitle={t('cover_subtitle')} generatedAtIso={model.generatedAtIso} texts={texts}>
      <View style={[styles.box, { flexGrow: 0, flexBasis: 'auto', padding: 12 }]}>
        <Meta label={t('date_range')} value={model.range.label} />
        {model.identity.name && <Meta label={t('patient')} value={model.identity.name} />}
        <Meta label={t('timezone')} value={model.timezone} />
      </View>
      <Text style={styles.note}>{model.disclaimers[0]}</Text>
    </ReportPage>
  );
}

function StatBox({ label, value }: { label: string; value: string | number }) {
  return (
    <View style={styles.box}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

export function SummaryPage({ model }: { model: ClinicianReportModel }) {
  const texts = reportTexts(model.language);
  const { t } = texts;
  const perMonth = (value: number | null) => (value === null ? t('not_available') : texts.number(value, 1));
  return (
    <ReportPage title={t('summary')} subtitle={model.range.label} generatedAtIso={model.generatedAtIso} texts={texts}>
      <Text style={styles.sectionTitle}>{t('outcomes')}</Text>
      <View style={styles.row}>
        <StatBox label={t('tracked_days_quality')} value={model.dataQuality.qualityLine} />
        <StatBox label={t('migraine_days_period')} value={model.outcomes.mmd} />
        <StatBox label={t('headache_days_period')} value={model.outcomes.mhd} />
      </View>
      <View style={styles.row}>
        <StatBox label={t('acute_medication_days')} value={model.outcomes.acuteMedicationDays} />
        <StatBox label={t('migraine_days_month')} value={perMonth(model.outcomes.mmdPerMonth)} />
        <StatBox label={t('headache_days_month')} value={perMonth(model.outcomes.mhdPerMonth)} />
      </View>
      <Text style={[styles.note, { marginTop: 0, marginBottom: 6 }]}>{t('headache_days_note')}</Text>
      <Text style={styles.sectionTitle}>{t('moh_status')}</Text>
      <Text style={[styles.value, { marginTop: 0, marginBottom: 8 }]}>{t(`moh_status_${model.moh.status}`)}</Text>
      <Text style={styles.paragraph}>{model.moh.text}</Text>

      <Text style={styles.sectionTitle}>{t('questionnaires_snapshot')}</Text>
      <View style={styles.row}>
        <StatBox label="HIT-6" value={model.questionnaires.hit6.score ?? t('not_available')} />
        <StatBox label="MIDAS" value={model.questionnaires.midas.score ?? t('not_available')} />
        <StatBox label="MSQ" value={model.questionnaires.msq.score ?? t('not_available')} />
      </View>

      <Text style={styles.sectionTitle}>{t('medication_snapshot')}</Text>
      <Meta label={t('preventives')} value={model.medications.currentPreventives.join(', ') || t('none')} />
      <Meta label={t('top_acute_meds')} value={model.medications.topAcuteMeds.map(v => t('med_days_short', { name: v.name, days: v.usageDays })).join(', ') || t('none')} />
      <Text style={styles.note}>{model.disclaimers[0]}</Text>
      <Text style={styles.note}>{model.disclaimers[1]}</Text>
    </ReportPage>
  );
}

export function TrendsPage({ model }: { model: ClinicianReportModel }) {
  const texts = reportTexts(model.language);
  const { t } = texts;
  const max = Math.max(1, ...model.trends.weeklyAttackStarts.map(v => v.count));
  return (
    <ReportPage title={t('trends')} subtitle={t('weekly_attack_starts')} generatedAtIso={model.generatedAtIso} texts={texts}>
      {model.trends.weeklyAttackStarts.slice(-12).map(point => (
        <View key={point.weekStart} style={styles.barRow}>
          <Text style={styles.barLabel}>{texts.date(point.weekStart)}</Text>
          <View style={styles.barTrack}>
            <View style={[styles.bar, { width: `${Math.round((point.count / max) * 100)}%` }]} />
          </View>
          <Text style={styles.barCount}>{point.count}</Text>
        </View>
      ))}

      <Text style={[styles.sectionTitle, { marginTop: 12 }]}>{t('all_weeks')}</Text>
      <View style={styles.table}>
        <View style={styles.thead}>
          <Text style={[styles.th, { width: '70%' }]}>{t('week_start')}</Text>
          <Text style={[styles.th, { width: '30%' }]}>{t('attack_starts')}</Text>
        </View>
        {model.trends.weeklyAttackStarts.map(point => (
          <View key={point.weekStart} style={styles.tr} wrap={false}>
            <Text style={[styles.td, { width: '70%' }]}>{texts.date(point.weekStart)}</Text>
            <Text style={[styles.td, { width: '30%' }]}>{point.count}</Text>
          </View>
        ))}
      </View>
    </ReportPage>
  );
}

const ATTACK_COLUMNS = [
  { label: 'col_date', width: '14%' },
  { label: 'col_hours', width: '11%' },
  { label: 'col_severity', width: '11%' },
  { label: 'col_symptoms', width: '25%' },
  { label: 'col_acute_meds', width: '23%' },
  { label: 'col_impact', width: '16%' },
] as const;

function AttackTablePage({
  rows,
  pageIndex,
  pageCount,
  generatedAtIso,
  texts,
}: {
  rows: ClinicianAttackRow[];
  pageIndex: number;
  pageCount: number;
  generatedAtIso: string;
  texts: ReportTexts;
}) {
  const { t } = texts;
  const attackRowKey = (row: ClinicianAttackRow) =>
    [
      row.date,
      row.durationHours ?? 'na',
      row.maxSeverity,
      row.symptoms.join('|'),
      row.acuteMeds.join('|'),
      row.impact ?? 'na',
    ].join('::');

  return (
    <ReportPage title={t('attacks_table')} subtitle={t('part_of', { page: pageIndex + 1, pages: pageCount })} generatedAtIso={generatedAtIso} texts={texts}>
      <View style={styles.table}>
        <View style={styles.thead}>
          {ATTACK_COLUMNS.map(col => (
            <Text key={col.label} style={[styles.th, { width: col.width }]}>{t(col.label)}</Text>
          ))}
        </View>
        {rows.map(row => (
          <View key={attackRowKey(row)} style={styles.tr} wrap={false}>
            <Text style={[styles.td, { width: ATTACK_COLUMNS[0].width }]}>{texts.date(row.date)}</Text>
            <Text style={[styles.td, { width: ATTACK_COLUMNS[1].width }]}>{row.durationHours === null ? t('not_available') : texts.number(row.durationHours)}</Text>
            <Text style={[styles.td, { width: ATTACK_COLUMNS[2].width }]}>{row.maxSeverity}</Text>
            <Text style={[styles.td, { width: ATTACK_COLUMNS[3].width }]}>{row.symptoms.map(s => texts.code('symptom_', s)).join(', ') || t('none')}</Text>
            <Text style={[styles.td, { width: ATTACK_COLUMNS[4].width }]}>{row.acuteMeds.join(', ') || t('none')}</Text>
            <Text style={[styles.td, { width: ATTACK_COLUMNS[5].width }]}>{row.impact ?? t('not_available')}</Text>
          </View>
        ))}
      </View>
    </ReportPage>
  );
}

export function AttacksTablePages({ model }: { model: ClinicianReportModel }) {
  const texts = reportTexts(model.language);
  const { t } = texts;
  if (model.attacks.pages.length === 0) {
    return (
      <ReportPage title={t('attacks_table')} generatedAtIso={model.generatedAtIso} texts={texts}>
        <Text style={styles.paragraph}>{t('no_attacks')}</Text>
      </ReportPage>
    );
  }
  return model.attacks.pages.map((rows, idx) => (
    <AttackTablePage
      key={`attacks-${rows[0]?.date ?? 'empty'}-${rows[rows.length - 1]?.date ?? 'empty'}-${rows.length}`}
      rows={rows}
      pageIndex={idx}
      pageCount={model.attacks.pages.length}
      generatedAtIso={model.generatedAtIso}
      texts={texts}
    />
  ));
}

export function MedsPage({ model }: { model: ClinicianReportModel }) {
  const texts = reportTexts(model.language);
  const { t } = texts;
  return (
    <ReportPage title={t('medications')} generatedAtIso={model.generatedAtIso} texts={texts}>
      <Text style={styles.sectionTitle}>{t('current_preventives')}</Text>
      {model.medications.currentPreventives.length
        ? model.medications.currentPreventives.map(item => (
            <Text key={item} style={styles.listItem}>{`•  ${item}`}</Text>
          ))
        : <Text style={styles.listItem}>{t('none')}</Text>}
      <Text style={[styles.sectionTitle, { marginTop: 12 }]}>{t('top_acute_meds_days')}</Text>
      {model.medications.topAcuteMeds.length
        ? model.medications.topAcuteMeds.map(item => (
            <Text key={item.name} style={styles.listItem}>{`•  ${t('med_days_line', { name: item.name, days: item.usageDays })}`}</Text>
          ))
        : <Text style={styles.listItem}>{t('none')}</Text>}
    </ReportPage>
  );
}

export function DiaryPage({ model }: { model: ClinicianReportModel }) {
  const texts = reportTexts(model.language);
  const { t } = texts;
  return (
    <ReportPage title={t('diary')} generatedAtIso={model.generatedAtIso} texts={texts}>
      <View style={styles.table}>
        <View style={styles.thead}>
          <Text style={[styles.th, { width: '34%' }]}>{t('col_date')}</Text>
          <Text style={[styles.th, { width: '33%' }]}>{t('day_type')}</Text>
          <Text style={[styles.th, { width: '33%' }]}>{t('col_impact')}</Text>
        </View>
        {model.diary.days.slice(-120).map(day => (
          <View key={day.date} style={styles.tr} wrap={false}>
            <Text style={[styles.td, { width: '34%' }]}>{texts.date(day.date)}</Text>
            <Text style={[styles.td, { width: '33%' }]}>{texts.code('day_', day.dayType)}</Text>
            <Text style={[styles.td, { width: '33%' }]}>{day.impact ?? t('not_available')}</Text>
          </View>
        ))}
      </View>
    </ReportPage>
  );
}

export function InsightsPage({ model }: { model: ClinicianReportModel }) {
  const texts = reportTexts(model.language);
  const { t } = texts;
  return (
    <ReportPage title={t('insights')} generatedAtIso={model.generatedAtIso} texts={texts}>
      <View style={styles.row}>
        <StatBox label={t('data_quality')} value={model.dataQuality.qualityLine} />
        <StatBox label={t('moh_guardrail')} value={t(`moh_status_${model.moh.status}`)} />
        <StatBox label={t('acute_medication_days')} value={model.outcomes.acuteMedicationDays} />
      </View>
      <Text style={styles.note}>{model.disclaimers[0]}</Text>
      <Text style={styles.note}>{model.disclaimers[1]}</Text>
    </ReportPage>
  );
}

export function CycleHormonesPage({ model }: { model: ClinicianReportModel }) {
  const cycle = model.cycleHormones;
  const texts = reportTexts(model.language);
  const { t } = texts;
  return (
    <ReportPage title={t('cycle')} generatedAtIso={model.generatedAtIso} texts={texts}>
      {!cycle && (
        <Text style={styles.paragraph}>{t('cycle_disabled')}</Text>
      )}
      {cycle && (
        <>
          <Text style={styles.paragraph}>
            {t('cycle_attacks', { count: cycle.attacksInWindow, total: cycle.totalAttacks, start: cycle.windowStart, end: cycle.windowEnd })}
          </Text>
          {cycle.hormoneProfile && <Meta label={t('hormone_profile')} value={texts.code('hormone_', cycle.hormoneProfile)} />}
          <Text style={styles.sectionTitle}>{t('relative_frequency')}</Text>
          {cycle.histogram.map(row => (
            <Text key={`hist-${row.relativeDay}`} style={styles.listItem}>{`${row.relativeDay}: ${row.count}`}</Text>
          ))}
          <Text style={[styles.sectionTitle, { marginTop: 12 }]}>{t('timeline_90')}</Text>
          <View style={styles.table}>
            <View style={styles.thead}>
              <Text style={[styles.th, { width: '34%' }]}>{t('col_date')}</Text>
              <Text style={[styles.th, { width: '33%' }]}>{t('bleeding')}</Text>
              <Text style={[styles.th, { width: '33%' }]}>{t('migraine')}</Text>
            </View>
            {cycle.timeline.slice(-90).map(day => (
              <View key={`cycle-${day.date}`} style={styles.tr} wrap={false}>
                <Text style={[styles.td, { width: '34%' }]}>{texts.date(day.date)}</Text>
                <Text style={[styles.td, { width: '33%' }]}>{day.bleeding ? t('yes') : t('no')}</Text>
                <Text style={[styles.td, { width: '33%' }]}>{day.migraine ? t('yes') : t('no')}</Text>
              </View>
            ))}
          </View>
        </>
      )}
    </ReportPage>
  );
}

export function ClinicianReportPdfDocument({ model }: { model: ClinicianReportModel }) {
  if (model.appointmentPrep) {
    return <AppointmentPrepPdfDocument model={model} />;
  }

  const show = (id: string) => model.sections.includes(id);
  return (
    <Document title={model.title} language={model.language}>
      {show('cover') && <CoverPage model={model} />}
      {show('summary') && <SummaryPage model={model} />}
      {show('trends') && <TrendsPage model={model} />}
      {show('attacks') && <AttacksTablePages model={model} />}
      {show('medications') && <MedsPage model={model} />}
      {show('diary') && <DiaryPage model={model} />}
      {show('insights') && <InsightsPage model={model} />}
      {show('cycle_hormones') && <CycleHormonesPage model={model} />}
    </Document>
  );
}
