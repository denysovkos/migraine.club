import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { UnsubscribeView } from './UnsubscribeView';

const { unsubscribe, search } = vi.hoisted(() => ({
  unsubscribe: vi.fn(),
  search: { value: new URLSearchParams('token=tok') },
}));

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('next/navigation', () => ({ useSearchParams: () => search.value }));
vi.mock('./emailApi', () => ({ unsubscribe }));

beforeEach(() => {
  unsubscribe.mockReset();
  search.value = new URLSearchParams('token=tok');
});

describe('UnsubscribeView', () => {
  it('asks before unsubscribing, then confirms', async () => {
    unsubscribe.mockResolvedValue('done');
    render(<UnsubscribeView />);

    expect(unsubscribe).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'confirm' }));

    expect(await screen.findByTestId('unsubscribe-done')).toHaveTextContent('done_title');
    expect(unsubscribe).toHaveBeenCalledWith('tok');
    expect(screen.getByRole('link', { name: 'settings_link' })).toHaveAttribute('href', '/dashboard/settings/notifications');
  });

  it('says a link without a token is invalid', () => {
    search.value = new URLSearchParams('');
    render(<UnsubscribeView />);

    expect(screen.getByTestId('unsubscribe-invalid')).toHaveTextContent('invalid');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('says a forged link is invalid, and lets a failure be retried', async () => {
    unsubscribe.mockResolvedValueOnce('failed').mockResolvedValueOnce('invalid');
    render(<UnsubscribeView />);

    fireEvent.click(screen.getByRole('button', { name: 'confirm' }));

    expect(await screen.findByText('error')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'confirm' }));

    expect(await screen.findByTestId('unsubscribe-invalid')).toBeInTheDocument();
  });
});
