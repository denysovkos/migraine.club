import messages from '@migraine/locales/en.json';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { OutcomesView } from './OutcomesView';

// Recharts measures a real layout box, which jsdom reports as zero and
// vitest-fail-on-console would turn into a failure, so it is stubbed. The
// stub captures BarChart's `data` prop: DOM-text assertions cannot notice the
// self-reported band leaking into the chart's series without rendering as
// text, the raw prop can.
let capturedChartData: unknown;
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  BarChart: ({ data, children }: { data: unknown; children: React.ReactNode }) => {
    capturedChartData = data;
    return <div>{children}</div>;
  },
  Bar: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Cell: () => null,
  XAxis: () => null,
  YAxis: () => null,
  ReferenceLine: () => null,
}));

const { fetchIntakeMock } = vi.hoisted(() => ({ fetchIntakeMock: vi.fn() }));

vi.mock('@/features/intake/intakeApi', () => ({ fetchIntake: fetchIntakeMock }));

type Json = Record<string, unknown>;

function outcomes(overrides: Json = {}): Json {
  return {
    windowDays: 90,
    timezone: 'UTC',
    totals: {
      mmdMin: 19,
      mmdMax: 24,
      mhdMin: 25,
      mhdMax: 30,
      acuteMedicationDays: 13,
      coverage: { totalDays: 90, recordedDays: 85, missingDays: 5 },
    },
    daily: [],
    ...overrides,
  };
}

const SETTINGS = { baselineStart: null, baselineEnd: null, preferredWindowDays: 90, timezone: 'UTC' };

const MONTHLY = {
  timezone: 'UTC',
  months: [
    { month: '2026-11', mmd: 6, mmdMax: 6, mhd: 8, mhdMax: 8, acuteMedicationDays: 4, coverage: { totalDays: 30, recordedDays: 30, missingDays: 0 } },
  ],
};

let outcomesBody: Json;
let settingsBody: Json;
let failOutcomes: boolean;
let requests: Array<{ url: string; init?: RequestInit }>;

function intakeDto(frequencyBand: string | null, status: 'completed' | 'skipped' = 'completed') {
  return {
    status,
    currentStep: 4,
    version: 1,
    completedAt: status === 'completed' ? new Date().toISOString() : null,
    answers: { frequency: frequencyBand ? { band: frequencyBand } : null, triggers: null, medications: null, habits: null },
  };
}

async function renderOutcomes() {
  await act(async () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <OutcomesView />
      </NextIntlClientProvider>,
    );
  });
}

beforeEach(() => {
  fetchIntakeMock.mockReset();
  fetchIntakeMock.mockResolvedValue(intakeDto(null));
  capturedChartData = undefined;
  outcomesBody = outcomes();
  settingsBody = SETTINGS;
  failOutcomes = false;
  requests = [];
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    requests.push({ url, init });
    const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;
    if (url.includes('/api/outcomes/settings')) {
      return ok(settingsBody);
    }
    if (url.includes('/api/outcomes/monthly')) {
      return ok(MONTHLY);
    }
    if (url.includes('/api/outcomes')) {
      return failOutcomes ? ({ ok: false, status: 500, json: async () => ({}) } as Response) : ok(outcomesBody);
    }
    return { ok: false, status: 404, json: async () => ({}) } as Response;
  }) as typeof fetch;
});

function outcomesRequests() {
  return requests.filter(r => /\/api\/outcomes\?/.test(r.url)).map(r => new URL(r.url, 'http://x').searchParams);
}

describe('OutcomesView headline', () => {
  it('shows migraine days scaled to a month, with how many days were logged', async () => {
    await renderOutcomes();

    expect(await screen.findByTestId('outcomes-mmd')).toHaveTextContent('6.3');
    expect(screen.getByText('19 migraine days in the last 90 days.')).toBeInTheDocument();
    expect(screen.getByTestId('outcomes-coverage')).toHaveTextContent('85 of 90');
    expect(screen.getByRole('progressbar', { name: 'Days logged' }).firstElementChild).toHaveStyle({ width: '94%' });
    expect(screen.getByText(/5 days aren't logged/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Fill in' })).toHaveAttribute('href', '/dashboard/diary');
    expect(screen.getByTestId('outcomes-headache')).toHaveTextContent('8.3');
    expect(screen.getByTestId('outcomes-meds')).toHaveTextContent('4.3');
    // No baseline yet: no comparison chip, and the card invites setting one.
    expect(screen.queryByTestId('outcomes-change')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Set a baseline' })).toBeInTheDocument();
  });

  it('compares with the baseline and says when it counts as a response', async () => {
    outcomesBody = outcomes({
      totals: { mmdMin: 12, mmdMax: 12, mhdMin: 15, mhdMax: 15, acuteMedicationDays: 9, coverage: { totalDays: 90, recordedDays: 90, missingDays: 0 } },
      baseline: { from: '2026-06-01', to: '2026-08-29', mmd: 28, mhd: 33 },
      responder50: { status: 'YES', baselineMmd: 28, currentMmd: 12 },
    });
    await renderOutcomes();

    expect(await screen.findByTestId('outcomes-change')).toHaveTextContent('57% fewer than baseline');
    expect(screen.getByText(/Your baseline was 9.3 a month/)).toBeInTheDocument();
    expect(screen.getByText(/the mark that migraine studies commonly use/)).toBeInTheDocument();
    expect(screen.getByTestId('outcomes-headache')).toHaveTextContent('−6 a month');
    expect(screen.getByRole('heading', { name: 'Baseline from Jun 1, 2026' })).toBeInTheDocument();
    expect(screen.queryByText(/aren't logged/)).not.toBeInTheDocument();
  });

  it('marks an increase and explains when coverage is too thin to judge', async () => {
    outcomesBody = outcomes({
      totals: { mmdMin: 9, mmdMax: 9, mhdMin: 9, mhdMax: 9, acuteMedicationDays: 0, coverage: { totalDays: 90, recordedDays: 60, missingDays: 30 } },
      baseline: { from: '2026-06-01', to: '2026-08-29', mmd: 6, mhd: 6 },
      responder50: { status: 'NA', reason: 'INSUFFICIENT_COVERAGE' },
    });
    await renderOutcomes();

    expect(await screen.findByTestId('outcomes-change')).toHaveTextContent('50% more than baseline');
    expect(screen.getByText(/Log at least 80% of days/)).toBeInTheDocument();
  });
});

describe('OutcomesView period', () => {
  it('starts on the saved window and refetches when a preset is chosen', async () => {
    settingsBody = { ...SETTINGS, preferredWindowDays: 30 };
    await renderOutcomes();

    expect(screen.getByRole('radio', { name: '30 days' })).toBeChecked();
    expect(outcomesRequests().at(-1)?.get('windowDays')).toBe('30');

    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: '6 months' }));
    });

    const last = outcomesRequests().at(-1)!;

    expect(last.get('windowDays')).toBe('180');
    expect(screen.getByRole('radio', { name: '6 months' })).toBeChecked();
  });

  it('applies a valid custom range and blocks an invalid one', async () => {
    await renderOutcomes();
    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: 'Custom' }));
    });

    const from = screen.getByLabelText('Custom from date');
    const to = screen.getByLabelText('Custom to date');
    fireEvent.change(from, { target: { value: '2026-02-10' } });
    fireEvent.change(to, { target: { value: '2026-02-01' } });

    expect(screen.getByRole('button', { name: 'Show' })).toBeDisabled();
    expect(screen.getByText(/Pick a start and end date/)).toBeInTheDocument();

    fireEvent.change(to, { target: { value: '2026-03-11' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    });

    const last = outcomesRequests().at(-1)!;

    expect(last.get('from')).toBe('2026-02-10');
    expect(last.get('to')).toBe('2026-03-11');
    expect(last.get('windowDays')).toBe('30');
  });
});

describe('OutcomesView baseline', () => {
  it('saves a start date for a window as long as the period', async () => {
    await renderOutcomes();
    fireEvent.click(screen.getByRole('button', { name: 'Set' }));
    fireEvent.change(screen.getByLabelText('Baseline starts on'), { target: { value: '2026-05-01' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Save baseline' }));
    });

    const put = requests.find(r => r.init?.method === 'PUT')!;

    expect(put.url).toBe('/api/outcomes/settings');
    expect(JSON.parse(String(put.init!.body))).toEqual({ baselineFrom: '2026-05-01', baselineTo: null, preferredWindowDays: 90 });
  });

  it('clears a set baseline', async () => {
    outcomesBody = outcomes({ baseline: { from: '2026-06-01', to: '2026-08-29', mmd: 28, mhd: 33 } });
    await renderOutcomes();
    fireEvent.click(screen.getByRole('button', { name: 'Change' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    });

    const put = requests.find(r => r.init?.method === 'PUT')!;

    expect(JSON.parse(String(put.init!.body))).toEqual({ baselineFrom: null, baselineTo: null, preferredWindowDays: 90 });
  });
});

describe('OutcomesView errors', () => {
  it('offers a retry when the summary fails, and recovers', async () => {
    failOutcomes = true;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await renderOutcomes();

    expect(warn).toHaveBeenCalledWith('outcomes: summary failed', expect.any(Error));

    expect(screen.getByRole('alert')).toHaveTextContent('Couldn\'t load your outcomes.');

    failOutcomes = false;
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });

    expect(await screen.findByTestId('outcomes-mmd')).toHaveTextContent('6.3');

    warn.mockRestore();
  });
});

describe('OutcomesView self-reported baseline separation', () => {
  it('renders the self-reported line once, never in the measured figures or the chart data', async () => {
    fetchIntakeMock.mockResolvedValue(intakeDto('15_plus'));
    await renderOutcomes();

    const line = await screen.findByText(/Self-reported, not measured/);

    expect(line).toHaveTextContent('Before tracking, you told us: 15 or more a month. Self-reported, not measured.');
    expect(screen.getByTestId('outcomes-hero')).not.toHaveTextContent('15 or more a month');
    expect(within(screen.getByTestId('outcomes-hero')).getByTestId('outcomes-mmd')).toHaveTextContent('6.3');

    const bodyText = document.body.textContent ?? '';

    expect(bodyText.split('15 or more a month').length - 1).toBe(1);
    expect(capturedChartData).toEqual([{ month: '2026-11', label: 'Nov', mmd: 6, partial: expect.any(Boolean) }]);
    expect(JSON.stringify(capturedChartData)).not.toContain('15_plus');
  });

  it('does not render the self-reported line when intake was skipped', async () => {
    fetchIntakeMock.mockResolvedValue(intakeDto(null, 'skipped'));
    await renderOutcomes();
    await screen.findByTestId('outcomes-mmd');

    expect(screen.queryByText(/Self-reported, not measured/)).not.toBeInTheDocument();
  });

  it('fails open: a rejected intake fetch leaves outcomes rendering normally', async () => {
    fetchIntakeMock.mockRejectedValue(new Error('boom'));
    await renderOutcomes();

    expect(await screen.findByTestId('outcomes-mmd')).toHaveTextContent('6.3');
    expect(screen.queryByText(/Self-reported, not measured/)).not.toBeInTheDocument();
  });
});
