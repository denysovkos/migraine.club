// GET/PUT /api/user/diary-reminder: the gentle daily diary reminder.

export type DiaryReminder = { enabled: boolean; time: string };

export async function fetchDiaryReminder(): Promise<DiaryReminder> {
  const res = await fetch('/api/user/diary-reminder', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to load diary reminder setting');
  }
  return await res.json() as DiaryReminder;
}

export async function saveDiaryReminder(value: DiaryReminder): Promise<DiaryReminder> {
  const res = await fetch('/api/user/diary-reminder', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
  if (!res.ok) {
    throw new Error('Failed to update diary reminder setting');
  }
  return await res.json() as DiaryReminder;
}
