import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ReportBuilder } from './ReportBuilder';

const { requestPdf } = vi.hoisted(() => ({ requestPdf: vi.fn() }));
vi.mock('./clinicianPdf', () => ({ requestClinicianReportPdf: requestPdf }));
vi.mock('@/features/reports/clinician/clinicianPdf', () => ({ requestClinicianReportPdf: requestPdf }));
vi.mock('@/utils/analytics', () => ({ trackEvent: vi.fn() }));

function renderBuilder(locale: string) {
  render(<NextIntlClientProvider locale={locale} messages={{}}><ReportBuilder /></NextIntlClientProvider>);
}

describe('ReportBuilder', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('starts in the app language when the report exists in it, else in English', () => {
    renderBuilder('de');

    expect(screen.getByLabelText('Report language')).toHaveValue('de');
  });

  it('previews and exports in the chosen language', async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response('<p>Arztbericht</p>'));
    vi.stubGlobal('fetch', fetchMock);
    requestPdf.mockResolvedValue(new Response(JSON.stringify({ error: 'x' }), { status: 500 }));
    renderBuilder('uk');

    expect(screen.getByLabelText('Report language')).toHaveValue('en');

    fireEvent.change(screen.getByLabelText('Report language'), { target: { value: 'de' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue to preview' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Download PDF' }));

    expect(decodeURIComponent(fetchMock.mock.calls[0]![0])).toContain('"language":"de"');

    await waitFor(() => expect(requestPdf).toHaveBeenCalledWith(expect.objectContaining({ language: 'de' })));
    await screen.findByText(/PDF generation failed/);
  });
});
