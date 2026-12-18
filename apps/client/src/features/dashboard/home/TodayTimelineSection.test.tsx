import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TodayTimelineSection } from './TodayTimelineSection';

const { fetchOngoingMock, timelineProps } = vi.hoisted(() => ({
  fetchOngoingMock: vi.fn(),
  timelineProps: [] as Array<{ ongoing: unknown; loadingOngoing: boolean; showDiaryLink?: boolean }>,
}));

vi.mock('@/features/dashboard/migrennity/dataHelpers', () => ({ fetchOngoingEpisode: fetchOngoingMock }));
vi.mock('@/hooks/useDataVersion', () => ({ useDataVersion: () => 0 }));
vi.mock('@/features/dashboard/migrennity/TodayTimeline', () => ({
  TodayTimeline: (props: { ongoing: { id: string } | null; loadingOngoing: boolean; showDiaryLink?: boolean }) => {
    timelineProps.push(props);
    return <div data-testid="timeline">{props.loadingOngoing ? 'loading' : (props.ongoing?.id ?? 'none')}</div>;
  },
}));

afterEach(() => {
  fetchOngoingMock.mockReset();
  timelineProps.length = 0;
});

describe('TodayTimelineSection', () => {
  it('loads the ongoing attack and hands it to the timeline', async () => {
    fetchOngoingMock.mockResolvedValue({ id: 'ep-1', isOngoing: true });
    render(<TodayTimelineSection />);

    expect(screen.getByTestId('timeline')).toHaveTextContent('loading');
    expect(await screen.findByText('ep-1')).toBeInTheDocument();
    // On the diary page the timeline does not link back to the diary.
    expect(timelineProps.at(-1)?.showDiaryLink).toBe(false);
  });

  it('shows the timeline without an attack when none is ongoing', async () => {
    fetchOngoingMock.mockResolvedValue(null);
    render(<TodayTimelineSection />);

    expect(await screen.findByText('none')).toBeInTheDocument();
  });
});
