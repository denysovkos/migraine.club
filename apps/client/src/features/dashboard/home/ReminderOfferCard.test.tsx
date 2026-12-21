import messages from '@migraine/locales/en.json';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { REMINDER_OFFER_DISMISSED_KEY, ReminderOfferCard } from './ReminderOfferCard';

const mocks = vi.hoisted(() => ({
  range: vi.fn(),
  read: vi.fn(),
  save: vi.fn(),
  subscribe: vi.fn(),
  ios: vi.fn(),
  env: { NEXT_PUBLIC_VAPID_PUBLIC_KEY: 'key' as string | undefined },
}));

vi.mock('@/features/diary/diaryApi', () => ({ fetchDiaryRange: mocks.range }));
vi.mock('@/features/notifications/diaryReminderApi', () => ({ fetchDiaryReminder: mocks.read, saveDiaryReminder: mocks.save }));
vi.mock('@/features/notifications/push', () => ({ subscribeToPush: mocks.subscribe, isIOS: mocks.ios, isStandalone: () => false }));
vi.mock('@/libs/Env', () => ({ Env: mocks.env }));

async function renderCard() {
  await act(async () => {
    render(
      <NextIntlClientProvider locale="en" messages={messages}>
        <ReminderOfferCard />
      </NextIntlClientProvider>,
    );
  });
}

const click = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal('Notification', { permission: 'default' });
  vi.stubGlobal('PushManager', class {});
  Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true });
  mocks.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = 'key';
  mocks.ios.mockReturnValue(false);
  mocks.range.mockResolvedValue({ entries: [{ localDate: '2026-12-20', dayType: 'none' }] });
  mocks.read.mockResolvedValue({ enabled: false, time: '20:00' });
  mocks.save.mockImplementation(async v => v);
  mocks.subscribe.mockResolvedValue('granted');
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe('ReminderOfferCard', () => {
  it('subscribes and turns the reminder on in one tap', async () => {
    await renderCard();
    await click('Remind me at 20:00');

    expect(mocks.subscribe).toHaveBeenCalledWith('key', expect.any(String));
    expect(mocks.save).toHaveBeenCalledWith({ enabled: true, time: '20:00' });
    expect(screen.getByTestId('reminder-offer-done')).toHaveTextContent('20:00');
  });

  it('does not turn the reminder on when notifications are refused', async () => {
    mocks.subscribe.mockResolvedValue('denied');
    await renderCard();
    await click('Remind me at 20:00');

    expect(mocks.save).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Notifications are not allowed');
  });

  it('shows an error when saving fails', async () => {
    mocks.save.mockRejectedValue(new Error('offline'));
    await renderCard();
    await click('Remind me at 20:00');

    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t turn the reminder on');
  });

  it('stays gone after it is dismissed', async () => {
    await renderCard();
    await click('Not now');

    expect(screen.queryByTestId('reminder-offer')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(REMINDER_OFFER_DISMISSED_KEY)).toBe('1');
  });

  it('tells an iPhone user to install the app first', async () => {
    mocks.ios.mockReturnValue(true);
    await renderCard();

    expect(screen.getByRole('link', { name: 'Show me how' })).toHaveAttribute('href', '/dashboard/settings/notifications');
  });

  it.each([
    ['the diary is empty', () => mocks.range.mockResolvedValue({ entries: [] })],
    ['the reminder is already on', () => mocks.read.mockResolvedValue({ enabled: true, time: '20:00' })],
    ['push is not configured', () => {
      mocks.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = undefined;
    }],
    ['notifications are blocked', () => vi.stubGlobal('Notification', { permission: 'denied' })],
    ['the diary cannot be read', () => mocks.range.mockRejectedValue(new Error('offline'))],
  ])('stays hidden when %s', async (_name, arrange) => {
    arrange();
    await renderCard();

    expect(screen.queryByTestId('reminder-offer')).not.toBeInTheDocument();
  });
});
