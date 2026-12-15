import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}(${Object.values(values).join(',')})` : key,
}));

const { MedicationsSettingsPage } = await import('./MedicationsSettingsPage');

const med = { id: 'm1', label: 'Suma', medicationClass: 'triptan', isAcute: true, isPinned: true, defaultDose: null, defaultUnit: null };

function fakeWorker() {
  const target = new EventTarget();
  Object.defineProperty(navigator, 'serviceWorker', { value: target, configurable: true });
  return (data: unknown) => target.dispatchEvent(Object.assign(new Event('message'), { data }));
}

let fetchMock: ReturnType<typeof vi.fn>;
let lists: { pinned: unknown[]; recentlyUsed: unknown[] }[];

beforeEach(() => {
  lists = [];
  fetchMock = vi.fn(async (url: string) => {
    if (url === '/api/user-medications') {
      return new Response(JSON.stringify(lists.shift() ?? { pinned: [med], recentlyUsed: [med] }));
    }
    return new Response(JSON.stringify({ month: '2026-12', medications: [] }));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('MedicationsSettingsPage', () => {
  it('reads the list again when the service worker reports a newer copy', async () => {
    const post = fakeWorker();
    lists.push({ pinned: [med], recentlyUsed: [] });
    render(<MedicationsSettingsPage />);

    expect(await screen.findByText('No recent intakes yet.')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Suma/ })).toHaveLength(1);

    await act(async () => {
      post({ type: 'DATA_UPDATED', path: '/api/user-medications' });
    });

    expect(await screen.findAllByRole('button', { name: /Suma/ })).toHaveLength(2);
    expect(screen.queryByText('No recent intakes yet.')).not.toBeInTheDocument();
  });
});
