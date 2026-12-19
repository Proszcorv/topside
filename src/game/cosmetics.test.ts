import { describe, expect, it } from 'vitest';
import { COSMETICS, DESIGNS, lookFor } from './cosmetics';

describe('cosmetics', () => {
  const none = { bestStreak: 0, bestAltitude: 0, bullseyes: 0 };
  const all = { bestStreak: 7, bestAltitude: 2300, bullseyes: 10 };

  it('unlock at a 3 and 7 day streak, the top rank and 10 bullseyes', () => {
    expect(COSMETICS.filter((c) => c.unlocked(none))).toEqual([]);
    expect(COSMETICS.every((c) => c.unlocked(all))).toBe(true);
    expect(COSMETICS.filter((c) => c.unlocked({ ...none, bestStreak: 3 })).map((c) => c.id)).toEqual(['flag']);
    expect(COSMETICS.filter((c) => c.unlocked({ ...none, bestAltitude: 2299 }))).toEqual([]);
  });

  it('wears only what is both chosen and unlocked', () => {
    const chosen = { flag: true, balloon: true, smoke: false, design: 'chemtech' };
    expect(lookFor(chosen, none)).toEqual({ flag: false, balloon: false, design: null, smoke: false });
    expect(lookFor(chosen, all)).toEqual({ flag: true, balloon: true, design: 'chemtech', smoke: false });
  });

  it('takes only a known design, and drops the old gold trim', () => {
    const all = { bestStreak: 7, bestAltitude: 2300, bullseyes: 10 };
    expect(lookFor({ design: 'golden' }, all).design).toBeNull();
    expect(lookFor({ design: true }, all).design).toBeNull();
    expect(lookFor({ trim: true } as never, all)).toEqual({ flag: false, balloon: false, design: null, smoke: false });
    expect(DESIGNS.map((d) => d.id)).toEqual(['hextech', 'chemtech', 'shimmer']);
  });
});
