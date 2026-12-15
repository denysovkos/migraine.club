import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}(${Object.values(values).join(',')})` : key,
}));

const { FollowUpEditor } = await import('./FollowUpEditor');

let fetchMock: ReturnType<typeof vi.fn>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

describe('FollowUpEditor', () => {
  it('shows the previous visit and saves a new follow-up', async () => {
    fetchMock.mockResolvedValueOnce(json({
      followUp: null,
      previous: { id: 'old', appointmentPrepId: 'p0', changes: [{ action: 'STARTED', medication: 'Topiramate', detail: '25 mg' }], monitor: ['Tingling'], visit: { appointmentDate: '2026-09-01' } },
    }));
    render(<FollowUpEditor prepId="p1" />);

    expect(await screen.findByTestId('previous-follow-up')).toHaveTextContent('Topiramate (25 mg)');

    fireEvent.click(screen.getByRole('button', { name: 'add_change' }));
    fireEvent.change(screen.getByLabelText('change_action(1)'), { target: { value: 'DOSE_CHANGED' } });
    fireEvent.change(screen.getByLabelText('change_medication(1)'), { target: { value: ' Topiramate ' } });
    fireEvent.change(screen.getByLabelText('change_detail(1)'), { target: { value: '50 mg' } });
    fireEvent.change(screen.getByLabelText('monitor_label'), { target: { value: 'Sleep\n\nMood' } });
    fireEvent.change(screen.getByLabelText('next_visit_label'), { target: { value: '2027-03-01' } });

    fetchMock.mockResolvedValueOnce(json({
      followUp: { id: 'f1', appointmentPrepId: 'p1', changes: [{ action: 'DOSE_CHANGED', medication: 'Topiramate', detail: '50 mg' }], monitor: ['Sleep', 'Mood'], nextVisitDate: '2027-03-01' },
    }));
    fireEvent.click(screen.getByRole('button', { name: 'save' }));

    expect(await screen.findByRole('status')).toHaveTextContent('saved');

    const [url, init] = fetchMock.mock.calls[1]!;

    expect(url).toBe('/api/appointment-preps/p1/follow-up');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({
      changes: [{ action: 'DOSE_CHANGED', medication: 'Topiramate', detail: '50 mg' }],
      recommendations: null,
      monitor: ['Sleep', 'Mood'],
      nextVisitDate: '2027-03-01',
    });
    expect(screen.getByRole('button', { name: 'delete' })).toBeInTheDocument();
  });

  it('reports a rejected save and deletes a saved follow-up', async () => {
    fetchMock.mockResolvedValueOnce(json({
      followUp: { id: 'f1', appointmentPrepId: 'p1', changes: [], monitor: ['Sleep'], recommendations: 'Rest' },
      previous: null,
    }));
    render(<FollowUpEditor prepId="p1" />);

    expect(await screen.findByLabelText('recommendations_label')).toHaveValue('Rest');
    expect(screen.queryByTestId('previous-follow-up')).not.toBeInTheDocument();

    fetchMock.mockResolvedValueOnce(json({ error: 'VALIDATION_ERROR' }, 400));
    fireEvent.click(screen.getByRole('button', { name: 'save' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('invalid');

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'delete' }));
    });

    expect(screen.queryByRole('button', { name: 'delete' })).not.toBeInTheDocument();

    expect(fetchMock.mock.calls[2]![1].method).toBe('DELETE');
    expect(screen.getByLabelText('recommendations_label')).toHaveValue('');
  });

  it('shows an error when the follow-up cannot be loaded', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 500));
    render(<FollowUpEditor prepId="p1" />);

    expect(await screen.findByText('load_error')).toBeInTheDocument();
  });
});
