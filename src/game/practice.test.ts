import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../render/random';
import { practiceCategories, practiceGame, practiceSummary } from './practice';

describe('practice', () => {
  it('asks only from the chosen category, for as long as you like', () => {
    for (const { category } of practiceCategories()) {
      const game = practiceGame(category, mulberry32(7));
      for (let i = 0; i < 80; i++) {
        expect(game.current.template.category).toBe(category);
        game.answer(null);
        game.next();
      }
      // 80 misses put the ship at the bottom, but practice goes on
      expect(game.altitude).toBe(0);
      expect(game.done).toBe(false);
      expect(game.index).toBe(80);
    }
  });

  it('offers every category', () => {
    expect(practiceCategories().map((c) => c.category)).toContain('Item cost');
    expect(practiceCategories()).toHaveLength(12);
  });

  it('sums up a run', () => {
    const s = practiceSummary(['perfect', 'good', 'miss', 'bad']);
    expect(s.answers).toBe(4);
    expect(s.counts.perfect).toBe(1);
    expect(s.goodPct).toBe(50);
    expect(practiceSummary([]).goodPct).toBe(0);
  });
});
