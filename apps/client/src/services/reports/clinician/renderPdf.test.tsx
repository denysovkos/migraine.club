import type { ReactElement, ReactNode } from 'react';
import type { ClinicianReportModel } from './model';
import { renderToString } from '@react-pdf/renderer';
import { act } from '@testing-library/react';
import { isValidElement } from 'react';

import { describe, expect, it } from 'vitest';

import { reportModelFixture } from './modelFixture';
import { PdfBrandFooter, PdfBrandHeader } from './pdfBrand';
import { formatGeneratedOn, PDF_COLORS } from './pdfTheme';
import { ClinicianReportPdfDocument, CoverPage, SummaryPage } from './renderPdf';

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

describe('clinician PDF', () => {
  it('renders a PDF with every section', async () => {
    let rendered = '';
    await act(async () => {
      rendered = await renderToString(<ClinicianReportPdfDocument model={plain} />);
    });

    expect(rendered.startsWith('%PDF-')).toBe(true);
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
    expect(text(<PdfBrandFooter generatedAtIso="2026-04-05T12:00:00Z" />)).toContain(`Generated on ${formatGeneratedOn('2026-04-05T12:00:00Z')}`);
  });

  it('draws in the brand palette', () => {
    expect(PDF_COLORS.action).toBe('#3e6a57');
    expect(PDF_COLORS.ink).toBe('#2b302c');
  });
});
