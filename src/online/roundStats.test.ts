import { describe, expect, it } from 'vitest';
import { shareAtLeast, toRoundStats } from './roundStats';

describe('round stats', () => {
  it('builds a 7×6 table from the server rows', () => {
    const s = toRoundStats([
      { round: 1, band: 0, players: 2 },
      { round: 1, band: 5, players: 8 },
      { round: 7, band: 2, players: 10 },
      { round: 9, band: 0, players: 99 }, // out of range: ignored
    ]);
    expect(s.rounds).toHaveLength(7);
    expect(s.rounds[0]).toEqual([2, 0, 0, 0, 0, 8]);
    expect(s.rounds[6][2]).toBe(10);
    expect(s.players).toBe(10);
  });

  it('counts the share at a band or better', () => {
    expect(shareAtLeast([1, 1, 2, 3, 2, 1], 'good')).toBe(40);
    expect(shareAtLeast([0, 0, 0, 0, 0, 0], 'good')).toBe(0);
    expect(shareAtLeast([3, 0, 0, 0, 0, 1], 'perfect')).toBe(75);
  });
});
