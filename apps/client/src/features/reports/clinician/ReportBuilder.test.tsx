import de from '@migraine/locales/de.json';
import en from '@migraine/locales/en.json';
import es from '@migraine/locales/es.json';
import fr from '@migraine/locales/fr.json';
import it_ from '@migraine/locales/it.json';
import pl from '@migraine/locales/pl.json';
import pt from '@migraine/locales/pt.json';
import uk from '@migraine/locales/uk.json';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { clinicianReportSectionIds } from '@/services/reports/clinician/config';

import { ReportBuilder } from './ReportBuilder';

const { requestPdf } = vi.hoisted(() => ({ requestPdf: vi.fn() }));
vi.mock('@/features/reports/clinician/clinicianPdf', () => ({ requestClinicianReportPdf: requestPdf }));
vi.mock('@/utils/analytics', () => ({ trackEvent: vi.fn() }));

const ALL = { en, de, uk, es, fr, it: it_, pl, pt };
type Locale = keyof typeof ALL;

function renderBuilder(locale: Locale) {
  render(
    <NextIntlClientProvider locale={locale} messages={ALL[locale]} timeZone="UTC">
      <ReportBuilder />
    </NextIntlClientProvider>,
  );
  return ALL[locale].ReportBuilder;
}

function stubFetch(response: () => Response) {
  const fetchMock = vi.fn(async (_url: string) => response());
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('ReportBuilder', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    requestPdf.mockReset();
  });

  it('starts in the app language when the report exists in it, else in English', () => {
    const t = renderBuilder('de');

    expect(screen.getByLabelText(t.language_label)).toHaveValue('de');
  });

  it.each(Object.keys(ALL) as Locale[])('names every report section in %s', (locale) => {
    const t = renderBuilder(locale);

    fireEvent.change(screen.getByLabelText(t.template_label), { target: { value: 'custom' } });

    expect(screen.getByText(t.page_title)).toBeInTheDocument();

    for (const id of clinicianReportSectionIds) {
      expect(screen.getByRole('checkbox', { name: t[`section_${id}`] })).toBeInTheDocument();
    }
  });

  it('previews and exports in the chosen language', async () => {
    const fetchMock = stubFetch(() => new Response('<p>Arztbericht</p>'));
    requestPdf.mockResolvedValue(new Response(JSON.stringify({ error: 'x' }), { status: 500 }));
    const t = renderBuilder('uk');

    expect(screen.getByLabelText(t.language_label)).toHaveValue('en');

    fireEvent.change(screen.getByLabelText(t.language_label), { target: { value: 'de' } });
    fireEvent.click(screen.getByRole('button', { name: t.preview_button }));
    fireEvent.click(await screen.findByRole('button', { name: t.pdf_button }));

    expect(decodeURIComponent(fetchMock.mock.calls[0]![0])).toContain('"language":"de"');

    await waitFor(() => expect(requestPdf).toHaveBeenCalledWith(expect.objectContaining({ language: 'de' })));

    expect(await screen.findByRole('alert')).toHaveTextContent(t.pdf_error);
  });

  it('says so on the first step when the preview fails', async () => {
    stubFetch(() => new Response('', { status: 500 }));
    const t = renderBuilder('uk');

    fireEvent.click(screen.getByRole('button', { name: t.preview_button }));

    expect(await screen.findByRole('alert')).toHaveTextContent(t.preview_error);
  });

  it('asks for the dates of a custom range before requesting anything', async () => {
    const fetchMock = stubFetch(() => new Response('<p>ok</p>'));
    const t = renderBuilder('en');

    fireEvent.change(screen.getByLabelText(t.range_label), { target: { value: 'custom' } });
    fireEvent.change(screen.getByLabelText(t.range_from), { target: { value: '2026-12-10' } });
    fireEvent.change(screen.getByLabelText(t.range_to), { target: { value: '2026-12-01' } });
    fireEvent.click(screen.getByRole('button', { name: t.preview_button }));

    expect(screen.getByRole('alert')).toHaveTextContent(t.range_invalid);
    expect(fetchMock).not.toHaveBeenCalled();

    // A cleared date doesn't get in the way of a preset range.
    fireEvent.change(screen.getByLabelText(t.range_to), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(t.range_label), { target: { value: 'last30' } });
    fireEvent.click(screen.getByRole('button', { name: t.preview_button }));

    await screen.findByRole('button', { name: t.pdf_button });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not offer to share a PDF made from earlier settings', async () => {
    stubFetch(() => new Response('<p>ok</p>'));
    requestPdf.mockImplementation(async () => new Response('pdf'));
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { share: vi.fn(), canShare: () => true }));
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    vi.spyOn(URL, 'revokeObjectURL').mockReturnValue();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue();
    const t = renderBuilder('en');

    fireEvent.click(screen.getByRole('button', { name: t.preview_button }));
    fireEvent.click(await screen.findByRole('button', { name: t.pdf_button }));
    await screen.findByRole('button', { name: t.share });

    fireEvent.click(screen.getByRole('button', { name: t.edit }));
    fireEvent.click(screen.getByRole('button', { name: t.preview_button }));
    await screen.findByRole('button', { name: t.pdf_button });

    expect(screen.queryByRole('button', { name: t.share })).not.toBeInTheDocument();
  });
});
