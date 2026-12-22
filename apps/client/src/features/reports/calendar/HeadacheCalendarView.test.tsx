import type { HeadacheCalendar } from './calendarApi';
import de from '@migraine/locales/de.json';
import messages from '@migraine/locales/en.json';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { calendarFixture } from './calendarFixture';
import { HeadacheCalendarView } from './HeadacheCalendarView';

const search = vi.hoisted(() => ({ value: new URLSearchParams() }));
vi.mock('next/navigation', () => ({ useSearchParams: () => search.value }));
const pdf = vi.hoisted(() => ({ render: vi.fn(), download: vi.fn() }));
vi.mock('./renderCalendarPdf', async original => ({ ...await original<object>(), renderCalendarPdf: pdf.render }));
vi.mock('@/utils/downloadBlob', () => ({ downloadBlob: pdf.download }));

function respond(status: number, body: unknown) {
  const mock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', mock);
  return mock;
}

function renderView(locale: 'en' | 'de' = 'en') {
  return render(
    <NextIntlClientProvider locale={locale} messages={locale === 'de' ? de : messages} timeZone="UTC">
      <HeadacheCalendarView />
    </NextIntlClientProvider>,
  );
}

const ready = (over: Partial<HeadacheCalendar> = {}) => respond(200, { ...calendarFixture, ...over });

describe('HeadacheCalendarView', () => {
  beforeEach(() => {
    search.value = new URLSearchParams();
    pdf.render.mockReset().mockResolvedValue(new Blob(['pdf']));
    pdf.download.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the month, its totals and the days with pain or medicine', async () => {
    ready();
    renderView();

    expect(await screen.findByRole('heading', { level: 1, name: 'February 2026' })).toBeInTheDocument();
    expect(screen.getByText('Headache days').parentElement).toHaveTextContent('2');

    const days = screen.getAllByTestId('calendar-day');

    expect(days).toHaveLength(3);
    expect(days[0]).toHaveTextContent('Migraine · Strength 4 of 5 · 14.5 h');
    expect(within(days[0]!).getAllByRole('listitem').map(li => li.textContent)).toEqual([
      'Sumatriptan 50 mg, helped partly',
      'Sumatriptan 50 mg, effect not recorded',
      'Цитрамон, helped',
      'Cefaly, helped partly',
      'Nerve block, effect not recorded',
    ]);
    expect(days[2]).toHaveTextContent('Medicine only');
    expect(screen.getByText(/2 days have no entry/)).toBeInTheDocument();
    expect(screen.queryByText('Погана ніч')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Previous month' })).toHaveAttribute('href', '/dashboard/reports/calendar?month=2026-01');
    expect(screen.getByRole('link', { name: 'Next month' })).toHaveAttribute('href', '/dashboard/reports/calendar?month=2026-03');
  });

  it('downloads the PDF with the chosen language, name and notes', async () => {
    ready();
    renderView();
    fireEvent.change(await screen.findByLabelText('PDF language'), { target: { value: 'de' } });
    fireEvent.change(screen.getByLabelText('Name on the page (optional)'), { target: { value: 'Erika' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Add my personal notes/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF' }));

    await waitFor(() => expect(pdf.download).toHaveBeenCalledWith({ blob: expect.any(Blob), filename: 'kopfschmerzkalender-2026-02.pdf' }));

    expect(pdf.render).toHaveBeenCalledWith(calendarFixture, { language: 'de', name: 'Erika', withNotes: true });
  });

  it('starts in German for a German reader, without notes', async () => {
    ready();
    renderView('de');
    fireEvent.click(await screen.findByRole('button', { name: 'PDF herunterladen' }));

    await waitFor(() => expect(pdf.render).toHaveBeenCalledWith(calendarFixture, { language: 'de', name: '', withNotes: false }));

    expect(await screen.findByRole('button', { name: 'PDF herunterladen' })).toBeEnabled();
  });

  it('says when the PDF fails and lets it be tried again', async () => {
    ready();
    pdf.render.mockRejectedValue(new Error('no'));
    renderView();
    fireEvent.click(await screen.findByRole('button', { name: 'Download PDF' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('The PDF couldn\'t be created.');
    expect(screen.getByRole('button', { name: 'Download PDF' })).toBeEnabled();
    expect(pdf.download).not.toHaveBeenCalled();
  });

  it('marks an unfinished month and an empty one', async () => {
    ready({ complete: false, days: calendarFixture.days.slice(0, 2), totals: { headacheDays: 0, migraineDays: 0, medicationDays: 0, recordedDays: 2, totalDays: 2 } });
    renderView();

    expect(await screen.findByText(/This month isn't over yet/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Next month' })).not.toBeInTheDocument();
    expect(screen.getByText('No headaches or acute medicine recorded this month.')).toBeInTheDocument();
    expect(screen.queryByText(/no entry/)).not.toBeInTheDocument();
  });

  it('asks for consent and retries a failure', async () => {
    respond(403, {});
    const view = renderView();

    expect(await screen.findByRole('link', { name: 'Open privacy settings' })).toHaveAttribute('href', '/dashboard/settings/privacy');

    view.unmount();
    respond(500, {});
    renderView();
    const retry = await screen.findByRole('button', { name: 'Try again' });
    ready();
    fireEvent.click(retry);

    expect(await screen.findByRole('heading', { name: 'February 2026' })).toBeInTheDocument();
  });

  it('refuses a malformed month without asking the server', async () => {
    search.value = new URLSearchParams('month=2026-13');
    const mock = ready();
    renderView();

    expect(screen.getByText(/This month isn't available/)).toBeInTheDocument();
    expect(mock).not.toHaveBeenCalled();
  });
});
