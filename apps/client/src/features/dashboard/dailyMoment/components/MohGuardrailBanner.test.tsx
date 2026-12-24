import messages from '@migraine/locales/en.json';
import { render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchMohStatus = vi.hoisted(() => vi.fn());

vi.mock('@/features/quickAdd/acuteMedsApi', () => ({ fetchMohStatus }));

const { MohGuardrailBanner } = await import('./MohGuardrailBanner');

const count = (status: string, days: number, threshold: number) => ({ status, rolling30DaysUsed: days, threshold });

function renderBanner() {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <MohGuardrailBanner />
    </NextIntlClientProvider>,
  );
}

describe('MohGuardrailBanner', () => {
  beforeEach(() => {
    fetchMohStatus.mockReset();
  });

  it('states the days and the ICHD-3 number of the class that is highest', async () => {
    fetchMohStatus.mockResolvedValue({
      status: 'exceeded',
      perClass: [count('approaching', 8, 10), count('exceeded', 16, 15)],
      multiClass: count('exceeded', 20, 10),
    });
    renderBanner();

    const banner = await screen.findByTestId('medication-days');

    expect(banner).toHaveTextContent('Acute medication: 16 days in 30');
    expect(banner).toHaveTextContent('ICHD-3 uses 15 days a month');
    expect(banner).toHaveTextContent('not an assessment');
    expect(banner).not.toHaveTextContent(/risk|exceeded|guardrail/i);
    expect(screen.getByRole('link', { name: 'Open the report for your doctor' })).toHaveAttribute('href', '/dashboard/reports/clinician');
  });

  it('uses the count over all classes when only that one is high', async () => {
    fetchMohStatus.mockResolvedValue({ status: 'approaching', perClass: [count('ok', 4, 10)], multiClass: count('approaching', 9, 10) });
    renderBanner();

    expect(await screen.findByText('Acute medication: 9 days in 30')).toBeInTheDocument();
  });

  it('shows nothing after few days', async () => {
    fetchMohStatus.mockResolvedValue({ status: 'ok', perClass: [count('ok', 2, 10)], multiClass: count('ok', 2, 10) });
    const { container } = renderBanner();
    await waitFor(() => expect(fetchMohStatus).toHaveBeenCalled());

    expect(container).toBeEmptyDOMElement();
  });

  it('shows nothing when the request fails', async () => {
    fetchMohStatus.mockImplementation(async () => {
      throw new Error('down');
    });
    const { container } = renderBanner();
    await waitFor(() => expect(fetchMohStatus).toHaveBeenCalled());

    expect(container).toBeEmptyDOMElement();
  });
});
