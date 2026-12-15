import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next-intl', () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}(${Object.values(values).join(',')})` : key,
}));

const { SupplyEditor } = await import('./SupplyEditor');

const MED = '00000000-0000-4000-8000-000000000001';
const TRACKED = {
  userMedicationId: MED,
  label: 'Suma',
  medicationClass: 'triptan',
  stock: { remaining: 4, counted: 6, countedAt: '2026-12-01T08:00:00.000Z', lowThreshold: 2, low: false },
  monthly: { limit: 9, used: 2, remaining: 7, status: 'ok' as const },
};

let fetchMock: ReturnType<typeof vi.fn>;
let sent: any;

beforeEach(() => {
  sent = undefined;
  fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
    sent = JSON.parse(init.body as string);
    return new Response(JSON.stringify({ ...TRACKED, monthly: { limit: 6, used: 2, remaining: 4, status: 'ok' } }));
  });
  vi.stubGlobal('fetch', fetchMock);
});

describe('SupplyEditor', () => {
  it('keeps the count when only the monthly limit changes', async () => {
    const onSaved = vi.fn();
    render(<SupplyEditor userMedicationId={MED} entry={TRACKED} onSaved={onSaved} />);

    expect(screen.getByTestId('supply-summary')).toHaveTextContent('left(4) · month_used(2,9)');
    expect(screen.getByLabelText('stock_label')).toHaveValue('4');

    await userEvent.clear(screen.getByLabelText('limit_label'));
    await userEvent.type(screen.getByLabelText('limit_label'), '6');
    await userEvent.click(screen.getByRole('button', { name: 'save' }));

    expect(await screen.findByText('saved')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(`/api/user-medications/${MED}/supply`, expect.objectContaining({ method: 'PUT' }));
    expect(sent).toEqual({ lowStockThreshold: 2, monthlyDoseLimit: 6 });
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ monthly: expect.objectContaining({ limit: 6 }) }));
  });

  it('sends a new count, and empty fields as not tracked', async () => {
    render(<SupplyEditor userMedicationId={MED} entry={undefined} onSaved={vi.fn()} />);

    expect(screen.queryByTestId('supply-summary')).not.toBeInTheDocument();
    expect(screen.getByLabelText('threshold_label')).toBeDisabled();

    await userEvent.type(screen.getByLabelText('stock_label'), '12');
    await userEvent.type(screen.getByLabelText('threshold_label'), '3');
    await userEvent.click(screen.getByRole('button', { name: 'save' }));

    expect(await screen.findByText('saved')).toBeInTheDocument();
    expect(sent).toEqual({ stockCount: 12, lowStockThreshold: 3, monthlyDoseLimit: null });
  });

  it('refuses numbers out of range without calling the server', async () => {
    render(<SupplyEditor userMedicationId={MED} entry={undefined} onSaved={vi.fn()} />);

    await userEvent.type(screen.getByLabelText('limit_label'), '0');
    await userEvent.click(screen.getByRole('button', { name: 'save' }));

    expect(screen.getByText('invalid')).toBeInTheDocument();
    expect(screen.getByLabelText('limit_label')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports a failed save', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 500 }));
    render(<SupplyEditor userMedicationId={MED} entry={TRACKED} onSaved={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'save' }));

    expect(await screen.findByText('failed')).toBeInTheDocument();
  });
});
