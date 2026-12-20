import { describe, expect, it } from 'vitest';
import { DESIGNS, lookFor } from './cosmetics';

describe('ship designs', () => {
  const none = { bestStreak: 0, bestAltitude: 0, bullseyes: 0 };
  const all = { bestStreak: 30, bestAltitude: 5000, bullseyes: 50 };

  it('each achievement unlocks one design', () => {
    const open = (p: typeof none) => DESIGNS.filter((d) => d.unlocked(p)).map((d) => d.id);
    expect(open(none)).toEqual([]);
    expect(open(all)).toEqual(['chemtech', 'hextech', 'shimmer']);
    expect(open({ ...none, bestStreak: 3 })).toEqual(['chemtech']);
    expect(open({ ...none, bestStreak: 7 })).toEqual(['chemtech', 'hextech']);
    expect(open({ ...none, bullseyes: 10 })).toEqual(['shimmer']);
    // reaching the stars alone unlocks nothing now
    expect(open({ ...none, bestAltitude: 5000 })).toEqual([]);
  });

  it('wears only a known design that is unlocked', () => {
    expect(lookFor({ design: 'hextech' }, { ...none, bestStreak: 3 }).design).toBeNull();
    expect(lookFor({ design: 'hextech' }, all).design).toBe('hextech');
    expect(lookFor({ design: 'golden' }, all).design).toBeNull();
    expect(lookFor({ design: true, flag: true, smoke: true }, all)).toEqual({ design: null });
  });
});
