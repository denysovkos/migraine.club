import { describe, expect, it } from 'vitest';

import { growthItems, nextGrowth, unlockedToday } from './growth';

describe('Ollie growth', () => {
  it('earns an item at 7, 30, 90 and 365 logged days and keeps it', () => {
    expect(growthItems(0)).toEqual([]);
    expect(growthItems(6)).toEqual([]);
    expect(growthItems(7)).toEqual(['scarf']);
    expect(growthItems(89)).toEqual(['scarf', 'flower']);
    expect(growthItems(400)).toEqual(['scarf', 'flower', 'hat', 'star']);
  });

  it('announces an item only on the day its entry reached it', () => {
    expect(unlockedToday(30, true)).toEqual({ days: 30, item: 'flower' });
    expect(unlockedToday(30, false)).toBeNull();
    expect(unlockedToday(31, true)).toBeNull();
  });

  it('says what comes next and how far away it is', () => {
    expect(nextGrowth(3)).toEqual({ item: 'scarf', daysLeft: 4 });
    expect(nextGrowth(30)).toEqual({ item: 'hat', daysLeft: 60 });
    expect(nextGrowth(365)).toBeNull();
  });
});
