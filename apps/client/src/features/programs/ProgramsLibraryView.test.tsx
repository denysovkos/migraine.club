import en from '@migraine/locales/en.json';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ProgramsLibraryView } from './ProgramsLibraryView';

vi.mock('@/features/snackbar', () => ({ showSnackbar: vi.fn() }));

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

const programs = [
  { id: 'sleep-regularity', title: 'Sleep Regularity', shape: 'daily-habit', durationWeeks: 6, citationCount: 3 },
  { id: 'acute-med-timing', title: 'Acute Med Timing', shape: 'per-attack-rule', durationWeeks: 6, citationCount: 1 },
];

const enrollment = (over: Record<string, unknown>) => ({ id: 1, programId: 'sleep-regularity', status: 'active', startDate: '2026-11-29', ...over });

function setup(opts: { enabled: boolean; enrollments: unknown[] }) {
  const calls: { url: string; method: string; body?: string }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, method: init?.method ?? 'GET', body: init?.body as string | undefined });
    if (url === '/api/programs/settings') {
      return json({ enabled: opts.enabled, notificationsConfig: {} });
    }
    if (url === '/api/programs') {
      return json({ programs });
    }
    if (url === '/api/programs/enrollments') {
      return json({ enrollments: opts.enrollments });
    }
    return json({});
  }));

  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="Europe/Berlin">
      <ProgramsLibraryView />
    </NextIntlClientProvider>,
  );
  return calls;
}

describe('ProgramsLibraryView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows your programs by name with a readable start date, and marks them in the library', async () => {
    setup({ enabled: true, enrollments: [enrollment({}), enrollment({ id: 2, status: 'ended', programId: 'acute-med-timing' })] });

    const mine = await screen.findAllByTestId('program-enrollment');

    expect(mine).toHaveLength(1);
    expect(mine[0]).toHaveTextContent('Sleep Regularity');
    expect(mine[0]).toHaveTextContent('Active');
    expect(mine[0]).toHaveTextContent('Started November 29, 2026');
    expect(screen.queryByText('sleep-regularity')).not.toBeInTheDocument();
    expect(within(mine[0]!).getByRole('link', { name: 'Progress' })).toHaveAttribute('href', '/dashboard/programs/sleep-regularity/progress');

    const library = screen.getByRole('region', { name: 'Explore programs' });

    expect(within(library).getByRole('link', { name: /Sleep Regularity\s*Started/ })).toHaveAttribute('href', '/dashboard/programs/sleep-regularity');
    expect(within(library).getByRole('link', { name: /Acute Med Timing/ })).not.toHaveTextContent('Started');
  });

  it('falls back to a readable name when the program is not in the library', async () => {
    setup({ enabled: true, enrollments: [enrollment({ programId: 'caffeine-cap' })] });

    expect(await screen.findByText('Caffeine cap')).toBeInTheDocument();
  });

  it('ends a program only after confirming', async () => {
    const user = userEvent.setup();
    const calls = setup({ enabled: true, enrollments: [enrollment({})] });

    await user.click(await screen.findByRole('button', { name: 'End' }));
    await user.click(screen.getByRole('button', { name: 'Keep it' }));

    expect(calls.some(c => c.url.endsWith('/end'))).toBe(false);

    await user.click(screen.getByRole('button', { name: 'End' }));
    await user.click(screen.getByRole('button', { name: 'Yes, end it' }));

    const end = calls.find(c => c.url === '/api/programs/sleep-regularity/end');

    expect(end?.method).toBe('POST');
    expect(JSON.parse(end!.body!)).toEqual({ enrollmentId: 1 });
  });

  it('offers resume for a paused program', async () => {
    const user = userEvent.setup();
    const calls = setup({ enabled: true, enrollments: [enrollment({ status: 'paused' })] });

    expect(await screen.findByText('Paused')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Resume' }));

    expect(calls.some(c => c.url === '/api/programs/sleep-regularity/resume')).toBe(true);
  });

  it('when the module is off, offers to turn it on and still shows the library', async () => {
    const user = userEvent.setup();
    const calls = setup({ enabled: false, enrollments: [] });

    expect(await screen.findByText('Programs are turned off')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Your programs' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Sleep Regularity/ })).toBeInTheDocument();
    expect(calls.some(c => c.url === '/api/programs/enrollments')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Turn on programs' }));

    const patch = calls.find(c => c.method === 'PATCH');

    expect(JSON.parse(patch!.body!)).toEqual({ enabled: true });
  });
});
