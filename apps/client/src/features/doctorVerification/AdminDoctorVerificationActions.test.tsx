import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AdminDoctorVerificationActions } from './AdminDoctorVerificationActions';

const seen = { updatedAt: '2026-12-01T10:00:00.000Z', fileId: 'file-1' };

function answer(status: number, body: unknown) {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetchMock);
  render(<AdminDoctorVerificationActions applicationId="app-1" seen={seen} />);
  return fetchMock;
}

describe('AdminDoctorVerificationActions', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('approves the version the admin was shown', async () => {
    const fetchMock = answer(200, { success: true });
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

    expect(await screen.findByText('Approved')).toBeInTheDocument();

    const [url, init] = fetchMock.mock.calls[0]!;

    expect(url).toBe('/api/admin/doctor-verification/applications/app-1/approve');
    expect(JSON.parse(init.body as string)).toEqual({ adminNotes: null, userFacingNote: null, seen });
  });

  it('rejects the version shown and says when it changed meanwhile', async () => {
    const fetchMock = answer(409, { error: 'The application changed' });
    fireEvent.change(screen.getByLabelText('Reject reason (required)'), { target: { value: 'No licence' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));

    expect(await screen.findByText('The application changed')).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body as string)).toMatchObject({ reason: 'No licence', seen });
  });
});
