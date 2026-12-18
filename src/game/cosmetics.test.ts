import { describe, expect, it } from 'vitest';
import { COSMETICS, lookFor } from './cosmetics';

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
    const chosen = { flag: true, balloon: true, smoke: false };
    expect(lookFor(chosen, none)).toEqual({ flag: false, balloon: false, trim: false, smoke: false });
    expect(lookFor(chosen, all)).toEqual({ flag: true, balloon: true, trim: false, smoke: false });
  });
});
