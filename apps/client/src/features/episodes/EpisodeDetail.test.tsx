import messages from '@migraine/locales/en.json';
import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  shared: { sharedPostId: null as string | null, isShared: false, loading: false },
  cycle: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }) }));
vi.mock('@/hooks/useCommunity', () => ({ useEpisodeSharedStatus: () => mocks.shared }));
vi.mock('@/features/cycle/cycleApi', () => ({ fetchCycleContext: mocks.cycle }));
vi.mock('@/features/intake/intakeApi', () => ({ fetchIntake: vi.fn(() => new Promise(() => {})) }));
vi.mock('./PainTimeline', () => ({ PainTimeline: () => <div data-testid="pain-timeline" /> }));

const { EpisodeDetail } = await import('./EpisodeDetail');

const EPISODE = {
  id: 3,
  userId: 'u1',
  attackType: 'migraine',
  startTime: '2026-12-10T08:00:00.000Z',
  endTime: '2026-12-10T11:00:00.000Z',
  isOngoing: false,
  intensity: 3,
  painLocation: 'LEFT',
  painType: 'THROBBING',
  symptoms: [],
  medicationIntakes: [],
  triggers: [],
  protectors: [],
  weatherContext: { wpiScore: 6.2, wpiLevel: 'high', kpIndex: null, deltaPressure: -7.1, temperatureDeviation: 0, humidity: 81, windSpeed: 3, uvi: 1 },
};

function renderDetail() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <EpisodeDetail episodeId={3} />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  mocks.shared = { sharedPostId: null, isShared: false, loading: false };
  mocks.cycle.mockResolvedValue({ enabled: true, cycleDay: 2, withinPerimenstrualWindow: true });
  globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => EPISODE })) as unknown as typeof fetch;
});

describe('EpisodeDetail', () => {
  it('puts the timeline under the summary and the context in one quiet strip', async () => {
    renderDetail();

    const context = await screen.findByRole('region', { name: 'Around this attack' });

    expect(screen.getByTestId('pain-timeline')).toBeInTheDocument();
    expect(within(context).getByText('High weather pain risk')).toBeInTheDocument();
    expect(await within(context).findByRole('link', { name: 'Cycle day 2, perimenstrual' })).toHaveAttribute('href', '/dashboard/diary');
    expect(within(context).getByRole('link', { name: 'Share with the community' })).toHaveAttribute('href', '/dashboard/community/new?episodeId=3');
    // The old stacked cards are gone.
    expect(screen.queryByText('Weather at attack start')).not.toBeInTheDocument();
    expect(screen.queryByText('Cycle context')).not.toBeInTheDocument();
  });

  it('links to the discussion once the attack is shared, and says when weather is missing', async () => {
    mocks.shared = { sharedPostId: 'p1', isShared: true, loading: false };
    mocks.cycle.mockResolvedValue({ enabled: false, cycleDay: null, withinPerimenstrualWindow: false });
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ ...EPISODE, weatherContext: null }) })) as unknown as typeof fetch;
    renderDetail();

    const context = await screen.findByRole('region', { name: 'Around this attack' });

    expect(within(context).getByRole('link', { name: 'Shared in the community' })).toHaveAttribute('href', '/dashboard/community/p1');
    expect(within(context).getByText('No weather data')).toBeInTheDocument();
    expect(within(context).queryByRole('link', { name: /Cycle day/ })).not.toBeInTheDocument();
  });

  it('reports an attack that does not exist', async () => {
    globalThis.fetch = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) })) as unknown as typeof fetch;
    renderDetail();

    expect(await screen.findByText('Attack not found')).toBeInTheDocument();
  });
});
