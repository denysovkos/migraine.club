import type { ReactElement, ReactNode } from 'react';
import type { ClinicianReportModel } from './model';
import { renderToString } from '@react-pdf/renderer';
import { act } from '@testing-library/react';
import { isValidElement } from 'react';

import { describe, expect, it, vi } from 'vitest';

import { reportModelFixture } from './modelFixture';
import { keepWordsWhole, PdfBrandFooter, PdfBrandHeader } from './pdfBrand';
import { PDF_COLORS } from './pdfTheme';
import { ClinicianReportPdfDocument, CoverPage, SummaryPage } from './renderPdf';
import { reportTexts } from './reportTexts';

// In the browser this is a URL; here react-pdf reads the file from disk.
vi.mock('./pdfFontFiles', () => ({
  pdfFontFiles: { regular: 'src/assets/fonts/Inter-Regular.ttf', bold: 'src/assets/fonts/Inter-Bold.ttf' },
}));

/** Every element of a react-pdf tree, with function components expanded. */
function walk(node: ReactNode, out: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(node)) {
    node.forEach(n => walk(n, out));
    return out;
  }
  if (!node || !isValidElement(node)) {
    return out;
  }
  out.push(node);
  if (typeof node.type === 'function') {
    walk((node.type as (p: unknown) => ReactNode)(node.props), out);
  }
  walk((node.props as { children?: ReactNode }).children, out);
  return out;
}

function text(node: ReactNode): string {
  return walk(node)
    .map(el => (el.props as { children?: unknown }).children)
    .flatMap(c => (Array.isArray(c) ? c : [c]))
    .filter((c): c is string | number => typeof c === 'string' || typeof c === 'number')
    .join(' ');
}

const plain: ClinicianReportModel = {
  ...reportModelFixture,
  appointmentPrep: null,
  sections: ['cover', 'summary', 'trends', 'attacks', 'medications', 'diary', 'insights', 'cycle_hormones'],
} as ClinicianReportModel;

const full: ClinicianReportModel = {
  ...plain,
  attacks: {
    total: 1,
    pageSize: 24,
    pages: [[{ date: '2026-03-10', durationHours: 1.3, maxSeverity: 4, symptoms: ['NAUSEA', 'PHOTOPHOBIA', 'Kribbeln'], acuteMeds: [], effectiveness: null, impact: null }]],
  },
  cycleHormones: {
    timeline: [{ date: '2026-03-10', bleeding: true, migraine: false }],
    attacksInWindow: 1,
    totalAttacks: 2,
    windowStart: -2,
    windowEnd: 3,
    hormoneProfile: 'combined_pill',
    histogram: [{ relativeDay: 0, count: 1 }],
  },
  // The server sends these in the report language.
  range: { from: '2026-03-01', to: '2026-04-05', label: '(range)' },
  dataQuality: { ...plain.dataQuality, qualityLine: '(quality)' },
  disclaimers: ['(info)', '(discuss)'],
};

describe('clinician PDF', () => {
  it('renders a PDF with every section', async () => {
    let rendered = '';
    await act(async () => {
      rendered = await renderToString(<ClinicianReportPdfDocument model={plain} />);
    });

    expect(rendered.startsWith('%PDF-')).toBe(true);
    // Built-in Helvetica has no Cyrillic or Polish letters.
    expect(rendered).toMatch(/\+Inter-Regular/);
    expect(rendered).toMatch(/\+Inter-Bold/);
    expect(rendered).not.toContain('Helvetica');
  });

  it('fits a full page of attacks with two-line rows on one page', async () => {
    const row = { date: '2026-03-10', durationHours: 26.5, maxSeverity: 4, symptoms: ['NAUSEA', 'PHOTOPHOBIA', 'PHONOPHOBIA'], acuteMeds: ['Суматриптан 50 mg', 'Naproxen'], effectiveness: null, impact: 3 };
    const rows = Array.from({ length: 24 }, (_, i) => ({ ...row, date: `2026-03-${String(i + 1).padStart(2, '0')}` }));
    const model: ClinicianReportModel = { ...plain, language: 'de', sections: ['attacks'], attacks: { total: 24, pageSize: 24, pages: [rows] } };
    let rendered = '';
    await act(async () => {
      rendered = await renderToString(<ClinicianReportPdfDocument model={model} />);
    });

    expect(rendered.match(/\/Type \/Page\b/g)).toHaveLength(1);
  });

  it('puts the brand header and footer on every page', () => {
    for (const Page of [CoverPage, SummaryPage]) {
      const tree = walk(<Page model={plain} />);

      expect(tree.some(el => el.type === PdfBrandHeader)).toBe(true);
      expect(tree.some(el => el.type === PdfBrandFooter)).toBe(true);
    }
  });

  it('keeps a space between labels and values', () => {
    const cover = text(<CoverPage model={plain} />);

    expect(cover).toContain('Date range');
    expect(cover).toContain(plain.range.label);
    expect(cover).not.toMatch(/Date range:\S/);
  });

  it('labels the header and dates the footer', () => {
    expect(text(<PdfBrandHeader label="Clinician export" />)).toMatch(/Migraine Club.*migraine\.club.*Clinician export/);
    expect(text(<PdfBrandFooter generatedAtIso="2026-04-05T12:00:00Z" texts={reportTexts('en')} />)).toContain('Generated on 2026-04-05 12:00');
    expect(text(<PdfBrandFooter generatedAtIso="2026-04-05T12:00:00Z" texts={reportTexts('de')} />)).toContain('Erstellt am 05.04.2026 12:00');
  });

  it('is German throughout when the report language is German', () => {
    const german = text(<ClinicianReportPdfDocument model={{ ...full, language: 'de' }} />);

    for (const expected of [
      'Zusammenfassung',
      'Migränetage im Zeitraum',
      '10 BIS 14 TAGE',
      'Übelkeit, Lichtempfindlichkeit, Kribbeln',
      '10.03.2026',
      '1,3',
      'Migränetag',
      'Kombinationspille',
      'Migräneattacken im Fenster von Tag -2 bis Tag 3 um den Blutungsbeginn: 1 von 2.',
      'Sumatriptan: 4 Einnahmetage',
    ]) {
      expect(german).toContain(expected);
    }
    for (const english of ['Migraine day', 'Severity', 'Summary', 'None', 'N/A', 'days', 'Yes', 'WATCH', '2026-03']) {
      expect(german).not.toContain(english);
    }
  });

  it('tells totals of the period apart from monthly averages', () => {
    const summary = text(<SummaryPage model={{ ...plain, outcomes: { ...plain.outcomes, mmd: 24, mmdPerMonth: 7.5, mhdPerMonth: null } }} />);

    expect(summary).toMatch(/Migraine days in this period 24/);
    expect(summary).toMatch(/Migraine days per 28 days 7\.5/);
    expect(summary).toMatch(/Headache days per 28 days N\/A/);
  });

  it('never hyphenates a word by English rules, and still cuts an endless one', () => {
    expect(keepWordsWhole('Geräuschempfindlichkeit')).toEqual(['Geräuschempfindlichkeit']);
    expect(keepWordsWhole('a'.repeat(70)).map(part => part.length)).toEqual([30, 30, 10]);
    expect(keepWordsWhole('')).toEqual(['']);
  });

  it('draws in the brand palette', () => {
    expect(PDF_COLORS.action).toBe('#3e6a57');
    expect(PDF_COLORS.ink).toBe('#2b302c');
  });
});
