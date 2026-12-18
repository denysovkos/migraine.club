import messages from '@migraine/locales/en.json';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const nav = vi.hoisted(() => ({
  search: new URLSearchParams(),
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
  useSearchParams: () => nav.search,
}));

const { EpisodesList } = await import('./EpisodesList');

function episode(id: number) {
  return {
    id,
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
  };
}

function respond(page: number, totalPages: number, ids: number[]) {
  return new Response(JSON.stringify({
    episodes: ids.map(episode),
    pagination: { page, limit: 10, total: totalPages * 10, totalPages },
  }), { status: 200 });
}

let fetchMock: ReturnType<typeof vi.fn>;
const openSpy = vi.fn();

function renderList() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <EpisodesList />
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  nav.search = new URLSearchParams();
  nav.push.mockReset();
  nav.replace.mockReset();
  openSpy.mockReset();
  fetchMock = vi.fn(async () => respond(1, 3, [1, 2]));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('open', openSpy);
});

afterEach(() => vi.unstubAllGlobals());

describe('EpisodesList', () => {
  it('loads the page named in the URL and links every card to its attack', async () => {
    nav.search = new URLSearchParams('page=2');
    fetchMock.mockImplementation(async () => respond(2, 3, [11, 12]));
    renderList();

    const cards = await screen.findAllByTestId('episode-card');

    expect(fetchMock).toHaveBeenCalledWith('/api/episodes?page=2&limit=10', expect.anything());
    expect(cards.map(c => c.getAttribute('href'))).toEqual(['/dashboard/episodes/11', '/dashboard/episodes/12']);
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
  });

  it('pages with real links that keep the page in the URL', async () => {
    nav.search = new URLSearchParams('page=2');
    fetchMock.mockImplementation(async () => respond(2, 3, [11]));
    renderList();

    const pager = await screen.findByRole('navigation', { name: 'Attack pages' });

    expect(within(pager).getByRole('link', { name: 'Previous' })).toHaveAttribute('href', '/dashboard/episodes');
    expect(within(pager).getByRole('link', { name: 'Next' })).toHaveAttribute('href', '/dashboard/episodes?page=3');
  });

  it('disables the ends of the pager', async () => {
    fetchMock.mockImplementation(async () => respond(1, 2, [1]));
    renderList();

    const pager = await screen.findByRole('navigation', { name: 'Attack pages' });

    expect(within(pager).getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(within(pager).getByRole('link', { name: 'Next' })).toBeInTheDocument();
  });

  it('moves a page past the end to the last page', async () => {
    nav.search = new URLSearchParams('page=9');
    fetchMock.mockImplementation(async () => respond(9, 3, []));
    renderList();

    await vi.waitFor(() => expect(nav.replace).toHaveBeenCalledWith('/dashboard/episodes?page=3'));
  });

  it('treats a malformed page as the first', async () => {
    nav.search = new URLSearchParams('page=abc');
    renderList();
    await screen.findAllByTestId('episode-card');

    expect(fetchMock).toHaveBeenCalledWith('/api/episodes?page=1&limit=10', expect.anything());
  });

  it('opens a table row on click, in a new tab with a modifier or the middle button', async () => {
    renderList();
    const table = await screen.findByRole('table');
    const rows = within(table).getAllByRole('row').slice(1);

    expect(rows[0]).toHaveAttribute('data-href', '/dashboard/episodes/1');
    expect(within(rows[0]!).getByRole('link')).toHaveAttribute('href', '/dashboard/episodes/1');

    fireEvent.click(rows[1]!.lastElementChild!);

    expect(nav.push).toHaveBeenCalledWith('/dashboard/episodes/2');

    fireEvent.click(rows[0]!.lastElementChild!, { metaKey: true });

    expect(openSpy).toHaveBeenCalledWith('/dashboard/episodes/1', '_blank', 'noopener');

    fireEvent(rows[1]!.lastElementChild!, new MouseEvent('auxclick', { bubbles: true, button: 1 }));

    expect(openSpy).toHaveBeenLastCalledWith('/dashboard/episodes/2', '_blank', 'noopener');
  });

  it('leaves a click on the row link to the browser', async () => {
    renderList();
    const table = await screen.findByRole('table');
    const link = within(within(table).getAllByRole('row')[1]!).getByRole('link');

    fireEvent.click(link);

    expect(nav.push).not.toHaveBeenCalled();
  });

  it('shows the empty state and a retry after a failure', async () => {
    fetchMock.mockImplementation(async () => respond(1, 0, []));
    const { unmount } = renderList();

    expect(await screen.findByRole('link', { name: 'Log your first attack' })).toHaveAttribute('href', '/dashboard/episodes/new');

    unmount();
    fetchMock.mockImplementation(async () => new Response('{}', { status: 500 }));
    renderList();

    expect(await screen.findByRole('alert')).toHaveTextContent('Couldn\'t load your attacks.');

    fetchMock.mockImplementation(async () => respond(1, 1, [5]));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findAllByTestId('episode-card')).toHaveLength(1);
  });
});
