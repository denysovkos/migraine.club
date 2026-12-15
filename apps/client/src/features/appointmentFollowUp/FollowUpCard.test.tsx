import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}(${Object.values(values).join(',')})` : key,
}));

const { FollowUpCard } = await import('./FollowUpCard');

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

const latest = (over: object) => new Response(JSON.stringify({
  followUp: { id: 'f', appointmentPrepId: 'prep-1', changes: [], monitor: [], visit: { appointmentDate: '2026-11-01' }, ...over },
}));

describe('FollowUpCard', () => {
  it('shows what to watch and the upcoming visit', async () => {
    fetchMock.mockResolvedValue(latest({ monitor: ['Side effects'], nextVisitDate: '2999-01-10' }));
    render(<FollowUpCard />);

    const card = await screen.findByTestId('follow-up-card');

    expect(card).toHaveTextContent('Side effects');
    expect(card).toHaveTextContent('card_next_visit');
    expect(screen.getByRole('link', { name: 'card_open' })).toHaveAttribute('href', '/dashboard/reports/appointment-prep/prep-1');
  });

  it('stays hidden with nothing to show, a past visit or a failed read', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ followUp: null })));
    const first = render(<FollowUpCard />);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    expect(screen.queryByTestId('follow-up-card')).not.toBeInTheDocument();

    first.unmount();
    fetchMock.mockResolvedValueOnce(latest({ monitor: ['x'], nextVisitDate: '2000-01-01' }));
    const second = render(<FollowUpCard />);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    expect(screen.queryByTestId('follow-up-card')).not.toBeInTheDocument();

    second.unmount();
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    render(<FollowUpCard />);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));

    expect(screen.queryByTestId('follow-up-card')).not.toBeInTheDocument();
  });
});
