import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}(${Object.values(values).join(',')})` : key,
}));

const { ActionPlanEditor } = await import('./ActionPlanEditor');

const EMPTY = { steps: [], redFlags: [], customRedFlags: [], doctorName: null, doctorPhone: null, emergencyPhone: null, notes: null, reviewedOn: null, updatedAt: null };

let fetchMock: ReturnType<typeof vi.fn>;

function respond(get: unknown, put?: (body: any) => Response) {
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      return put ? put(JSON.parse(init.body as string)) : new Response('{}', { status: 500 });
    }
    if (init?.method === 'DELETE') {
      return new Response(null, { status: 204 });
    }
    return get instanceof Response ? get : new Response(JSON.stringify(get));
  });
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('confirm', () => true);
});

describe('ActionPlanEditor', () => {
  it('saves steps, red flags and contacts as the API expects', async () => {
    let sent: any;
    respond(EMPTY, (body) => {
      sent = body;
      return new Response(JSON.stringify({ ...body, updatedAt: '2026-12-15T09:00:00.000Z' }));
    });
    render(<ActionPlanEditor />);

    await userEvent.click(await screen.findByRole('button', { name: 'step_add' }));
    await userEvent.type(screen.getByLabelText('step_medication'), 'Sumatriptan');
    await userEvent.type(screen.getByLabelText('step_dose'), '50 mg');
    await userEvent.selectOptions(screen.getByLabelText('step_wait'), '2');
    await userEvent.click(screen.getByRole('checkbox', { name: 'flag_THUNDERCLAP' }));
    await userEvent.click(screen.getByRole('button', { name: 'custom_flag_add' }));
    await userEvent.type(screen.getByLabelText('custom_flag_n(1)'), 'Vomiting');
    await userEvent.type(screen.getByLabelText('emergency_phone'), '112');
    await userEvent.click(screen.getByRole('button', { name: 'save' }));

    expect(await screen.findByText('saved')).toBeInTheDocument();
    expect(sent).toEqual({
      steps: [{ medication: 'Sumatriptan', dose: '50 mg', waitHours: 2, note: null }],
      redFlags: ['THUNDERCLAP'],
      customRedFlags: ['Vomiting'],
      doctorName: null,
      doctorPhone: null,
      emergencyPhone: '112',
      notes: null,
      reviewedOn: null,
    });
    expect(screen.getByRole('button', { name: 'delete' })).toBeInTheDocument();
  });

  it('reorders and removes steps', async () => {
    respond({
      ...EMPTY,
      steps: [
        { medication: 'First', dose: null, waitHours: null, note: null },
        { medication: 'Second', dose: null, waitHours: null, note: null },
      ],
    });
    render(<ActionPlanEditor />);

    await userEvent.click(await screen.findByRole('button', { name: 'step_down(1)' }));
    let inputs = screen.getAllByLabelText('step_medication');

    expect(inputs.map(i => (i as HTMLInputElement).value)).toEqual(['Second', 'First']);
    expect(screen.getByRole('button', { name: 'step_up(1)' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'step_remove(1)' }));
    inputs = screen.getAllByLabelText('step_medication');

    expect(inputs.map(i => (i as HTMLInputElement).value)).toEqual(['First']);
  });

  it('refuses an invalid phone number without calling the server', async () => {
    respond(EMPTY);
    render(<ActionPlanEditor />);

    await userEvent.type(await screen.findByLabelText('emergency_phone'), 'call me');

    expect(screen.getByRole('alert')).toHaveTextContent('phone_invalid');

    await userEvent.click(screen.getByRole('button', { name: 'save' }));

    expect(screen.getByText('invalid')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports a server validation error and a failed save differently', async () => {
    respond(EMPTY, () => new Response('{}', { status: 400 }));
    const { unmount } = render(<ActionPlanEditor />);
    await userEvent.click(await screen.findByRole('button', { name: 'save' }));

    expect(await screen.findByText('invalid')).toBeInTheDocument();

    unmount();
    respond(EMPTY, () => new Response('{}', { status: 500 }));
    render(<ActionPlanEditor />);
    await userEvent.click(await screen.findByRole('button', { name: 'save' }));

    expect(await screen.findByText('failed')).toBeInTheDocument();
  });

  it('deletes a saved plan', async () => {
    respond({ ...EMPTY, redFlags: ['SEIZURE'], updatedAt: '2026-12-15T09:00:00.000Z' });
    render(<ActionPlanEditor />);

    expect(await screen.findByRole('checkbox', { name: 'flag_SEIZURE' })).toBeChecked();

    await userEvent.click(screen.getByRole('button', { name: 'delete' }));

    expect(await screen.findByText('deleted')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'flag_SEIZURE' })).not.toBeChecked();
    expect(fetchMock).toHaveBeenCalledWith('/api/action-plan', { method: 'DELETE' });
  });

  it('explains missing consent and failed loads', async () => {
    respond(new Response(JSON.stringify({ code: 'CONSENT_REQUIRED' }), { status: 403 }));
    const { unmount } = render(<ActionPlanEditor />);

    expect(await screen.findByText('consent_required')).toBeInTheDocument();

    unmount();
    respond(new Response('{}', { status: 500 }));
    render(<ActionPlanEditor />);

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('load_failed'));
  });
});
