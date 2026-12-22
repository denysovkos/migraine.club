// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { calendarFixture } from './calendarFixture';
import { calendarFilename, renderCalendarPdf } from './renderCalendarPdf';

// The browser loads the fonts by URL, Node from disk.
vi.mock('@/services/reports/clinician/pdfFontFiles', () => ({
  pdfFontFiles: { regular: 'src/assets/fonts/Inter-Regular.ttf', bold: 'src/assets/fonts/Inter-Bold.ttf' },
}));

async function pages(blob: Blob): Promise<number> {
  const text = new TextDecoder('latin1').decode(await blob.arrayBuffer());

  expect(text.startsWith('%PDF-')).toBe(true);
  // The embedded font, so names in Cyrillic print.
  expect(text).toMatch(/\+Inter/);

  return text.match(/\/Type \/Page\b/g)?.length ?? 0;
}

describe('renderCalendarPdf', () => {
  // react-pdf drives its own reconciler outside React DOM's act() model.
  const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const act = scope.IS_REACT_ACT_ENVIRONMENT;

  beforeAll(() => {
    scope.IS_REACT_ACT_ENVIRONMENT = false;
  });

  afterAll(() => {
    scope.IS_REACT_ACT_ENVIRONMENT = act;
  });

  it('fits the month on one page', async () => {
    expect(await pages(await renderCalendarPdf(calendarFixture, { language: 'de', name: 'Erika Mustermann', withNotes: false }))).toBe(1);
  }, 20_000);

  it('prints notes on a second page only when asked', async () => {
    expect(await pages(await renderCalendarPdf(calendarFixture, { language: 'en', name: '', withNotes: true }))).toBe(2);

    const silent = { ...calendarFixture, days: calendarFixture.days.map(d => ({ ...d, notes: [] })) };

    expect(await pages(await renderCalendarPdf(silent, { language: 'en', name: '', withNotes: true }))).toBe(1);
  }, 20_000);

  it('keeps a full 31-day month on one page', async () => {
    const day = { ...calendarFixture.days[2]!, triggers: ['STRESS', 'SLEEP_ISSUE', 'FOOD', 'SKIPPED_MEAL', 'DEHYDRATION', 'CAFFEINE', 'ALCOHOL', 'HORMONES', 'SCREEN_TIME', 'WEATHER', 'EXERCISE', 'OTHER'].slice(0, 5) };
    const days = Array.from({ length: 31 }, (_, i) => ({ ...day, date: `2026-03-${String(i + 1).padStart(2, '0')}` }));

    expect(await pages(await renderCalendarPdf({ ...calendarFixture, month: '2026-03', days }, { language: 'de', name: 'X', withNotes: false }))).toBe(1);
  }, 20_000);

  it('names the file in the language of the page', () => {
    expect(calendarFilename('2026-02', 'de')).toBe('kopfschmerzkalender-2026-02.pdf');
    expect(calendarFilename('2026-02', 'en')).toBe('headache-calendar-2026-02.pdf');
  });
});
