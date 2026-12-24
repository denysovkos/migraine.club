import en from '@migraine/locales/en.json';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UserRoles } from './UserRoles';

const fetchMock = vi.fn();
const users = [{ id: 'user_a', role: 'user' }, { id: 'user_doc', role: 'doctor_verified' }];

function show() {
  render(<NextIntlClientProvider locale="en" messages={en}><UserRoles /></NextIntlClientProvider>);
}

describe('UserRoles', () => {
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ users })));
    vi.stubGlobal('fetch', fetchMock);
  });

  it('changes a role and shows a doctor as a doctor', async () => {
    show();
    const select = await screen.findByLabelText('Role of user_a');

    expect(screen.getByLabelText('Role of user_doc')).toHaveValue('doctor_verified');

    fireEvent.change(select, { target: { value: 'moderator' } });

    await waitFor(() => expect(select).toHaveValue('moderator'));

    expect(JSON.parse(fetchMock.mock.calls.at(-1)![1].body)).toEqual({ userId: 'user_a', role: 'moderator' });
  });

  it('keeps the old role when saving fails', async () => {
    show();
    const select = await screen.findByLabelText('Role of user_a');
    fetchMock.mockResolvedValue(new Response('{}', { status: 500 }));
    fireEvent.change(select, { target: { value: 'admin' } });

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not change the role.');
    expect(select).toHaveValue('user');
  });

  it('searches once the typing pauses', async () => {
    show();
    await screen.findByLabelText('Role of user_a');
    fetchMock.mockImplementation(async () => new Response('{"users":[]}'));
    const box = screen.getByRole('searchbox', { name: 'Search by ID' });
    fireEvent.change(box, { target: { value: 'x' } });
    fireEvent.change(box, { target: { value: 'xy' } });

    expect(await screen.findByText('No users found')).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/api/moderation/users?search=', '/api/moderation/users?search=xy']);
  });

  it.each([[403, 'You do not have access to admin tools.'], [500, 'Could not load the accounts.']])('explains a %s', async (status, text) => {
    fetchMock.mockResolvedValue(new Response('{}', { status }));
    show();

    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});
