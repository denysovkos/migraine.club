import type { ReactNode } from 'react';
import type { ClinicianAttackRow, ClinicianReportModel } from '@/services/reports/clinician/model';
import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
} from '@react-pdf/renderer';

import { AppointmentPrepPdfDocument } from '@/services/reports/clinician/appointmentPrepPdf';
import { PdfBrandFooter, PdfBrandHeader } from '@/services/reports/clinician/pdfBrand';
import { PDF_COLORS, PDF_PAGE_BOTTOM, PDF_PAGE_TOP, PDF_PAGE_X } from '@/services/reports/clinician/pdfTheme';

const styles = StyleSheet.create({
  page: {
    paddingTop: PDF_PAGE_TOP,
    paddingBottom: PDF_PAGE_BOTTOM,
    paddingHorizontal: PDF_PAGE_X,
    fontSize: 9.5,
    fontFamily: 'Helvetica',
    color: PDF_COLORS.ink,
    backgroundColor: PDF_COLORS.paper,
  },
  header: { fontSize: 18, marginBottom: 3, fontFamily: 'Helvetica-Bold', color: PDF_COLORS.ink },
  subheader: { fontSize: 10, marginBottom: 14, color: PDF_COLORS.muted },
  sectionTitle: {
    fontSize: 8,
    marginTop: 6,
    marginBottom: 6,
    fontFamily: 'Helvetica-Bold',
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
  value: { fontSize: 13, marginTop: 3, fontFamily: 'Helvetica-Bold', color: PDF_COLORS.ink },
  table: { border: `1 solid ${PDF_COLORS.line}`, borderRadius: 4, marginTop: 4 },
  tr: { flexDirection: 'row', borderBottom: `1 solid ${PDF_COLORS.line}` },
  thead: { flexDirection: 'row', backgroundColor: PDF_COLORS.tint, borderBottom: `1 solid ${PDF_COLORS.line}` },
  th: { paddingVertical: 5, paddingHorizontal: 5, fontSize: 7.5, fontFamily: 'Helvetica-Bold', color: PDF_COLORS.action },
  td: { paddingVertical: 4, paddingHorizontal: 5, fontSize: 8 },
  paragraph: { marginBottom: 6, lineHeight: 1.45 },
  note: { marginTop: 8, fontSize: 8, lineHeight: 1.45, color: PDF_COLORS.muted },
  listItem: { marginBottom: 4, lineHeight: 1.4 },
  metaRow: { flexDirection: 'row', marginBottom: 6 },
  metaLabel: { width: 90, color: PDF_COLORS.muted },
  metaValue: { flexGrow: 1, flexBasis: 0, fontFamily: 'Helvetica-Bold' },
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
  children,
}: {
  title: string;
  subtitle?: string;
  generatedAtIso: string;
  children?: ReactNode;
}) {
  return (
    <Page size="A4" style={styles.page}>
      <PdfBrandHeader label="Clinician export" />
      <Text style={styles.header}>{title}</Text>
      {subtitle ? <Text style={styles.subheader}>{subtitle}</Text> : <View style={{ marginBottom: 11 }} />}
      {children}
      <PdfBrandFooter generatedAtIso={generatedAtIso} />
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
  return (
    <ReportPage title={model.title} subtitle="Prepared from the patient's own headache diary" generatedAtIso={model.generatedAtIso}>
      <View style={[styles.box, { flexGrow: 0, flexBasis: 'auto', padding: 12 }]}>
        <Meta label="Date range" value={model.range.label} />
        {model.identity.name && <Meta label="Patient" value={model.identity.name} />}
        <Meta label="Timezone" value={model.timezone} />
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
  const prep = model.appointmentPrep;
  return (
    <ReportPage title="Summary" subtitle={model.range.label} generatedAtIso={model.generatedAtIso}>
      {prep && (
        <>
          <Text style={styles.sectionTitle}>Visit prep</Text>
          <Meta label="Appointment" value={prep.appointmentDate} />
          <Meta label="Visit" value={prep.visitLabel || 'Upcoming appointment'} />
          <Meta label="Clinician" value={prep.clinicianName || 'Not added'} />
          {prep.visitReason && <Meta label="Reason" value={prep.visitReason} />}
          <Meta label="Top concerns" value={prep.topConcerns.join(' | ') || 'None added'} />
          <Meta label="Questions" value={prep.doctorQuestions.join(' | ') || 'None added'} />
        </>
      )}

      <Text style={styles.sectionTitle}>Outcomes</Text>
      <View style={styles.row}>
        <StatBox label="Tracked days quality" value={model.dataQuality.qualityLine} />
        <StatBox label="MMD" value={model.outcomes.mmd} />
        <StatBox label="MHD" value={model.outcomes.mhd} />
      </View>
      <View style={styles.row}>
        <StatBox label="Acute medication days" value={model.outcomes.acuteMedicationDays} />
        <StatBox label="MOH status" value={model.moh.status.toUpperCase()} />
      </View>
      <Text style={styles.paragraph}>{model.moh.text}</Text>

      <Text style={styles.sectionTitle}>Questionnaires snapshot</Text>
      <View style={styles.row}>
        <StatBox label="HIT-6" value={model.questionnaires.hit6.score ?? 'N/A'} />
        <StatBox label="MIDAS" value={model.questionnaires.midas.score ?? 'N/A'} />
        <StatBox label="MSQ" value={model.questionnaires.msq.score ?? 'N/A'} />
      </View>

      <Text style={styles.sectionTitle}>Medication snapshot</Text>
      <Meta label="Preventives" value={model.medications.currentPreventives.join(', ') || 'None'} />
      <Meta label="Top acute meds" value={model.medications.topAcuteMeds.map(v => `${v.name} (${v.usageDays}d)`).join(', ') || 'None'} />
      <Text style={styles.note}>{model.disclaimers[0]}</Text>
      <Text style={styles.note}>{model.disclaimers[1]}</Text>
    </ReportPage>
  );
}

export function TrendsPage({ model }: { model: ClinicianReportModel }) {
  const max = Math.max(1, ...model.trends.weeklyAttackStarts.map(v => v.count));
  return (
    <ReportPage title="Trends" subtitle="Weekly attack starts" generatedAtIso={model.generatedAtIso}>
      {model.trends.weeklyAttackStarts.slice(-12).map(point => (
        <View key={point.weekStart} style={styles.barRow}>
          <Text style={styles.barLabel}>{point.weekStart}</Text>
          <View style={styles.barTrack}>
            <View style={[styles.bar, { width: `${Math.round((point.count / max) * 100)}%` }]} />
          </View>
          <Text style={styles.barCount}>{point.count}</Text>
        </View>
      ))}

      <Text style={[styles.sectionTitle, { marginTop: 12 }]}>All weeks</Text>
      <View style={styles.table}>
        <View style={styles.thead}>
          <Text style={[styles.th, { width: '70%' }]}>Week start</Text>
          <Text style={[styles.th, { width: '30%' }]}>Attack starts</Text>
        </View>
        {model.trends.weeklyAttackStarts.map(point => (
          <View key={point.weekStart} style={styles.tr} wrap={false}>
            <Text style={[styles.td, { width: '70%' }]}>{point.weekStart}</Text>
            <Text style={[styles.td, { width: '30%' }]}>{point.count}</Text>
          </View>
        ))}
      </View>
    </ReportPage>
  );
}

const ATTACK_COLUMNS = [
  { label: 'Date', width: '14%' },
  { label: 'Hours', width: '9%' },
  { label: 'Severity', width: '10%' },
  { label: 'Symptoms', width: '24%' },
  { label: 'Acute meds', width: '23%' },
  { label: 'Impact', width: '10%' },
  { label: 'Effect', width: '10%' },
] as const;

function AttackTablePage({
  rows,
  pageIndex,
  pageCount,
  generatedAtIso,
}: {
  rows: ClinicianAttackRow[];
  pageIndex: number;
  pageCount: number;
  generatedAtIso: string;
}) {
  const attackRowKey = (row: ClinicianAttackRow) =>
    [
      row.date,
      row.durationHours ?? 'na',
      row.maxSeverity,
      row.symptoms.join('|'),
      row.acuteMeds.join('|'),
      row.impact ?? 'na',
      row.effectiveness ?? 'na',
    ].join('::');

  return (
    <ReportPage title="Attacks table" subtitle={`Part ${pageIndex + 1} of ${pageCount}`} generatedAtIso={generatedAtIso}>
      <View style={styles.table}>
        <View style={styles.thead}>
          {ATTACK_COLUMNS.map(col => (
            <Text key={col.label} style={[styles.th, { width: col.width }]}>{col.label}</Text>
          ))}
        </View>
        {rows.map(row => (
          <View key={attackRowKey(row)} style={styles.tr} wrap={false}>
            <Text style={[styles.td, { width: '14%' }]}>{row.date}</Text>
            <Text style={[styles.td, { width: '9%' }]}>{row.durationHours ?? 'N/A'}</Text>
            <Text style={[styles.td, { width: '10%' }]}>{row.maxSeverity}</Text>
            <Text style={[styles.td, { width: '24%' }]}>{row.symptoms.join(', ') || 'None'}</Text>
            <Text style={[styles.td, { width: '23%' }]}>{row.acuteMeds.join(', ') || 'None'}</Text>
            <Text style={[styles.td, { width: '10%' }]}>{row.impact ?? 'N/A'}</Text>
            <Text style={[styles.td, { width: '10%' }]}>{row.effectiveness ?? 'N/A'}</Text>
          </View>
        ))}
      </View>
    </ReportPage>
  );
}

export function AttacksTablePages({ model }: { model: ClinicianReportModel }) {
  if (model.attacks.pages.length === 0) {
    return (
      <ReportPage title="Attacks table" generatedAtIso={model.generatedAtIso}>
        <Text style={styles.paragraph}>No attacks in selected range.</Text>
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
    />
  ));
}

export function MedsPage({ model }: { model: ClinicianReportModel }) {
  return (
    <ReportPage title="Medications" generatedAtIso={model.generatedAtIso}>
      <Text style={styles.sectionTitle}>Current preventives</Text>
      {model.medications.currentPreventives.length
        ? model.medications.currentPreventives.map(item => (
            <Text key={item} style={styles.listItem}>{`•  ${item}`}</Text>
          ))
        : <Text style={styles.listItem}>None</Text>}
      <Text style={[styles.sectionTitle, { marginTop: 12 }]}>Top acute medications by usage days</Text>
      {model.medications.topAcuteMeds.length
        ? model.medications.topAcuteMeds.map(item => (
            <Text key={item.name} style={styles.listItem}>{`•  ${item.name}: ${item.usageDays} days`}</Text>
          ))
        : <Text style={styles.listItem}>None</Text>}
    </ReportPage>
  );
}

export function DiaryPage({ model }: { model: ClinicianReportModel }) {
  return (
    <ReportPage title="Diary" generatedAtIso={model.generatedAtIso}>
      <View style={styles.table}>
        <View style={styles.thead}>
          <Text style={[styles.th, { width: '34%' }]}>Date</Text>
          <Text style={[styles.th, { width: '33%' }]}>Day type</Text>
          <Text style={[styles.th, { width: '33%' }]}>Impact</Text>
        </View>
        {model.diary.days.slice(-120).map(day => (
          <View key={day.date} style={styles.tr} wrap={false}>
            <Text style={[styles.td, { width: '34%' }]}>{day.date}</Text>
            <Text style={[styles.td, { width: '33%' }]}>{day.dayType}</Text>
            <Text style={[styles.td, { width: '33%' }]}>{day.impact ?? 'N/A'}</Text>
          </View>
        ))}
      </View>
    </ReportPage>
  );
}

export function InsightsPage({ model }: { model: ClinicianReportModel }) {
  return (
    <ReportPage title="Conservative insights" generatedAtIso={model.generatedAtIso}>
      <View style={styles.row}>
        <StatBox label="Data quality" value={model.dataQuality.qualityLine} />
        <StatBox label="MOH guardrail" value={model.moh.status.toUpperCase()} />
        <StatBox label="Acute medication days" value={model.outcomes.acuteMedicationDays} />
      </View>
      <Text style={styles.note}>{model.disclaimers[0]}</Text>
      <Text style={styles.note}>{model.disclaimers[1]}</Text>
    </ReportPage>
  );
}

export function CycleHormonesPage({ model }: { model: ClinicianReportModel }) {
  const cycle = model.cycleHormones;
  return (
    <ReportPage title="Cycle & hormones" generatedAtIso={model.generatedAtIso}>
      {!cycle && (
        <Text style={styles.paragraph}>Cycle section is disabled for this report.</Text>
      )}
      {cycle && (
        <>
          <Text style={styles.paragraph}>
            {`${cycle.attacksInWindow} of ${cycle.totalAttacks} migraine attacks occurred in ${cycle.windowStart}..${cycle.windowEnd} days from bleed start.`}
          </Text>
          {cycle.hormoneProfile && <Meta label="Hormone profile" value={cycle.hormoneProfile} />}
          <Text style={styles.sectionTitle}>Relative-day attack frequency</Text>
          {cycle.histogram.map(row => (
            <Text key={`hist-${row.relativeDay}`} style={styles.listItem}>{`${row.relativeDay}: ${row.count}`}</Text>
          ))}
          <Text style={[styles.sectionTitle, { marginTop: 12 }]}>Last 90 days timeline</Text>
          <View style={styles.table}>
            <View style={styles.thead}>
              <Text style={[styles.th, { width: '34%' }]}>Date</Text>
              <Text style={[styles.th, { width: '33%' }]}>Bleeding</Text>
              <Text style={[styles.th, { width: '33%' }]}>Migraine</Text>
            </View>
            {cycle.timeline.slice(-90).map(day => (
              <View key={`cycle-${day.date}`} style={styles.tr} wrap={false}>
                <Text style={[styles.td, { width: '34%' }]}>{day.date}</Text>
                <Text style={[styles.td, { width: '33%' }]}>{day.bleeding ? 'Yes' : 'No'}</Text>
                <Text style={[styles.td, { width: '33%' }]}>{day.migraine ? 'Yes' : 'No'}</Text>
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
    <Document>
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
