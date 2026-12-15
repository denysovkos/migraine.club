import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}(${Object.values(values).join(',')})` : key,
}));

const { SupplyBanner } = await import('./SupplyBanner');

const med = (id: string, over: object) => ({ userMedicationId: id, label: `Med ${id}`, medicationClass: 'triptan', stock: null, monthly: null, ...over });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

describe('SupplyBanner', () => {
  it('lists only the medications that need attention', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({
      month: '2026-12',
      medications: [
        med('a', { stock: { remaining: 1, counted: 6, countedAt: null, lowThreshold: 2, low: true } }),
        med('b', { stock: { remaining: 9, counted: 9, countedAt: null, lowThreshold: 2, low: false } }),
        med('c', { monthly: { limit: 9, used: 9, remaining: 0, status: 'reached' } }),
      ],
    })));
    render(<SupplyBanner />);

    const banner = await screen.findByTestId('supply-banner');

    expect(banner).toHaveTextContent('Med a');
    expect(banner).toHaveTextContent('left(1)');
    expect(banner).toHaveTextContent('Med c');
    expect(banner).toHaveTextContent('limit_reached(9,9)');
    expect(banner).not.toHaveTextContent('Med b');
    expect(screen.getByRole('link', { name: 'banner_manage' })).toHaveAttribute('href', '/dashboard/settings/medications');
  });

  it('stays hidden when nothing needs attention or the read fails', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ month: '2026-12', medications: [med('b', { monthly: { limit: 9, used: 1, remaining: 8, status: 'ok' } })] })));
    const { unmount } = render(<SupplyBanner />);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());

    expect(screen.queryByTestId('supply-banner')).not.toBeInTheDocument();

    unmount();
    fetchMock.mockRejectedValue(new TypeError('offline'));
    render(<SupplyBanner />);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    expect(screen.queryByTestId('supply-banner')).not.toBeInTheDocument();
  });
});
