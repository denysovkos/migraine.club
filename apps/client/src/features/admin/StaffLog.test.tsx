import type { StaffAction } from './staffLogApi';
import en from '@migraine/locales/en.json';
import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { StaffLog } from './StaffLog';
import { STAFF_ACTIONS } from './staffLogApi';

const row: StaffAction = {
  id: '1',
  action: 'role_changed',
  targetType: 'user',
  targetId: 'user_2',
  detail: 'moderator',
  createdAt: '2027-03-09T09:00:00.000Z',
  actorId: 'user_1',
  actorName: 'Boss',
};

function renderLog(...responses: Response[]) {
  const mock = vi.fn();
  responses.forEach(r => mock.mockResolvedValueOnce(r));
  vi.stubGlobal('fetch', mock);
  render(
    <NextIntlClientProvider locale="en" messages={en} timeZone="Europe/Berlin">
      <StaffLog />
    </NextIntlClientProvider>,
  );
}

const ok = (actions: StaffAction[]) => new Response(JSON.stringify({ actions }));

describe('StaffLog', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows who did what to whom', async () => {
    renderLog(ok([row, { ...row, id: '2', action: 'users_viewed', targetId: null, detail: null, actorName: '' }]));

    const [first, second] = await screen.findAllByRole('listitem');

    expect(first).toHaveTextContent('Changed a role · moderator');
    expect(first).toHaveTextContent('Boss · user_2');
    expect(second).toHaveTextContent('Opened the user list');
    expect(second).toHaveTextContent('Deleted account');
  });

  it('has a text for every action', () => {
    expect(Object.keys(en.Admin.staff_log.actions).sort()).toEqual([...STAFF_ACTIONS].sort());
  });

  it('turns non-admins away', async () => {
    renderLog(new Response('{}', { status: 403 }));

    expect(await screen.findByText('You do not have access to admin tools.')).toBeInTheDocument();
  });

  it('loads again after a failure', async () => {
    renderLog(new Response('{}', { status: 500 }), ok([]));
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Nothing recorded yet.')).toBeInTheDocument();
  });
});
