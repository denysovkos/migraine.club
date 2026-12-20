import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DiaryReminderSetting } from './DiaryReminderSetting';

const { fetchDiaryReminder, saveDiaryReminder } = vi.hoisted(() => ({
  fetchDiaryReminder: vi.fn<() => Promise<{ enabled: boolean; time: string }>>(),
  saveDiaryReminder: vi.fn<(v: { enabled: boolean; time: string }) => Promise<{ enabled: boolean; time: string }>>(),
}));

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
vi.mock('./diaryReminderApi', () => ({ fetchDiaryReminder, saveDiaryReminder }));

beforeEach(() => {
  fetchDiaryReminder.mockReset();
  saveDiaryReminder.mockReset();
});

describe('DiaryReminderSetting', () => {
  it('is off by default and hides the time until it is on', async () => {
    fetchDiaryReminder.mockResolvedValue({ enabled: false, time: '20:00' });
    render(<DiaryReminderSetting />);

    const toggle = screen.getByRole('switch', { name: 'diary_reminder_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    expect(toggle).not.toBeChecked();
    expect(screen.queryByLabelText('diary_reminder_time')).not.toBeInTheDocument();
  });

  it('turns on at the default time, then saves a new time', async () => {
    fetchDiaryReminder.mockResolvedValue({ enabled: false, time: '20:00' });
    saveDiaryReminder.mockImplementation(async v => v);
    render(<DiaryReminderSetting />);
    const toggle = screen.getByRole('switch', { name: 'diary_reminder_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    fireEvent.click(toggle);

    const time = await screen.findByLabelText('diary_reminder_time');

    expect(saveDiaryReminder).toHaveBeenCalledWith({ enabled: true, time: '20:00' });
    expect(time).toHaveValue('20:00');

    await waitFor(() => expect(time).toBeEnabled());
    fireEvent.change(time, { target: { value: '21:15' } });

    await waitFor(() => expect(saveDiaryReminder).toHaveBeenLastCalledWith({ enabled: true, time: '21:15' }));
  });

  it('keeps the old value and says so when saving fails', async () => {
    fetchDiaryReminder.mockResolvedValue({ enabled: false, time: '20:00' });
    saveDiaryReminder.mockRejectedValue(new Error('boom'));
    render(<DiaryReminderSetting />);
    const toggle = screen.getByRole('switch', { name: 'diary_reminder_title' });
    await waitFor(() => expect(toggle).toBeEnabled());

    fireEvent.click(toggle);

    expect(await screen.findByRole('alert')).toHaveTextContent('diary_reminder_error');
    expect(toggle).not.toBeChecked();
  });
});
