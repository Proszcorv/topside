import { describe, expect, it } from 'vitest';
import { BANDS, CLIMB, COMBO_MAX, COMBO_STEP } from '../game/scoring';
import { betterThan } from './api';
import sql from '../../supabase/schema.sql?raw';

describe('online results', () => {
  it('counts the share of other players beaten, ties half', () => {
    expect(betterThan({ players: 1, below: 0, equal: 1 })).toBe(100);
    expect(betterThan({ players: 5, below: 4, equal: 1 })).toBe(100);
    expect(betterThan({ players: 5, below: 0, equal: 1 })).toBe(0);
    expect(betterThan({ players: 5, below: 1, equal: 3 })).toBe(50);
  });

  it('the server scores dailies with the same climbs and combo as the game', () => {
    expect(sql).toContain(`array[${BANDS.map((b) => CLIMB[b]).join(', ')}]`);
    expect(sql).toContain(`least(${COMBO_MAX}, 1 + ${COMBO_STEP} * greatest(0, combo - 1))`);
    // bands 0-2 (perfect, great, good) build the combo
    expect(BANDS.slice(0, 3)).toEqual(['perfect', 'great', 'good']);
  });
});
