export type QuestId = 'hit6' | 'rateDoses' | 'cycle';

export type Quest = {
  id: QuestId;
  progress: number;
  goal: number;
  done: boolean;
  /** The oldest unrated dose of the month, for rateDoses. */
  nextDoseId?: string;
};

/** GET /api/quests: this month's optional quests. */
export type QuestMonth = {
  month: string;
  enabled: boolean;
  quests: Quest[];
  done: number;
};

export async function fetchQuests(): Promise<QuestMonth> {
  const res = await fetch('/api/quests', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to load quests');
  }
  return await res.json() as QuestMonth;
}

export async function saveMonthlyQuests(enabled: boolean): Promise<void> {
  const res = await fetch('/api/user/monthly-quests', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
  if (!res.ok) {
    throw new Error('Failed to save quests setting');
  }
}

/** Where each quest is done. */
export function questHref(q: Quest): string {
  switch (q.id) {
    case 'hit6':
      return '/dashboard/questionnaires';
    case 'rateDoses':
      return q.nextDoseId ? `/quick/dose/${q.nextDoseId}` : '/dashboard/outcomes';
    case 'cycle':
      return '/dashboard/cycle';
  }
}
