import en from '@migraine/locales/en.json';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ShareReportView } from './ShareReportView';

const setLocale = vi.hoisted(() => vi.fn());

vi.mock('./ShareIntlProvider', () => ({ useShareLocale: () => ({ locale: 'en', setLocale }) }));

const refuse = (code: string) => new Response(JSON.stringify({ error: code, code }), { status: 403 });

function renderView(...answers: Response[]) {
  const fetchMock = vi.fn();
  answers.forEach(a => fetchMock.mockResolvedValueOnce(a));
  vi.stubGlobal('fetch', fetchMock);
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <ShareReportView token="tok" />
    </NextIntlClientProvider>,
  );
  return fetchMock;
}

describe('ShareReportView with a PIN', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks for the PIN, sends it as a header, and asks again when it is wrong', async () => {
    const user = userEvent.setup();
    const fetchMock = renderView(refuse('PIN_REQUIRED'), refuse('PIN_WRONG'), refuse('PIN_WRONG'), refuse('PIN_LOCKED'));
    const input = await screen.findByLabelText('PIN');
    const submit = screen.getByRole('button', { name: 'Open report' });

    expect(submit).toBeDisabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await user.type(input, '12a34 56');
    await user.click(submit);

    expect(await screen.findByRole('alert')).toHaveTextContent('That PIN is not right.');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/share/tok', { headers: { 'X-Share-Pin': '123456' } });

    // The same PIN once more is another try, not a dead button.
    await user.click(screen.getByRole('button', { name: 'Open report' }));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Open report' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Open report' }));

    expect(await screen.findByText('Link locked')).toBeInTheDocument();
  });

  it('still shows other refusals', async () => {
    renderView(refuse('REVOKED'));

    expect(await screen.findByText('Link Revoked')).toBeInTheDocument();
  });
});
