import { RANKS } from './rank';

/** Ship decorations, earned by playing dailies. Archive and practice never count. */
export type CosmeticId = 'flag' | 'balloon' | 'trim' | 'smoke';

/** What the unlocks look at: the best streak ever, the best daily altitude and all bullseyes. */
export interface Progress {
  bestStreak: number;
  bestAltitude: number;
  bullseyes: number;
}

export interface Cosmetic {
  id: CosmeticId;
  name: string;
  /** How to earn it, shown while locked. */
  need: string;
  unlocked: (p: Progress) => boolean;
}

const STARS = RANKS[RANKS.length - 1];

export const COSMETICS: readonly Cosmetic[] = [
  { id: 'flag', name: 'Pennant', need: 'Fly a 3-day streak', unlocked: (p) => p.bestStreak >= 3 },
  { id: 'balloon', name: 'Copper balloon', need: 'Fly a 7-day streak', unlocked: (p) => p.bestStreak >= 7 },
  { id: 'trim', name: 'Gold trim', need: `Reach "${STARS[1]}" in a daily`, unlocked: (p) => p.bestAltitude >= STARS[0] },
  { id: 'smoke', name: 'Rainbow steam', need: 'Hit 10 bullseyes in dailies', unlocked: (p) => p.bullseyes >= 10 },
];

export type Look = Record<CosmeticId, boolean>;
export const PLAIN_LOOK: Look = { flag: false, balloon: false, trim: false, smoke: false };

/** What the ship wears: the player's choice, limited to what is unlocked. */
export function lookFor(chosen: Partial<Look>, p: Progress): Look {
  const look = { ...PLAIN_LOOK };
  for (const c of COSMETICS) look[c.id] = Boolean(chosen[c.id]) && c.unlocked(p);
  return look;
}
