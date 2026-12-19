import { RANKS } from './rank';

/** Ship decorations, earned by playing dailies. Archive and practice never count. */
export type CosmeticId = 'flag' | 'balloon' | 'design' | 'smoke';

/** The ship designs the 'design' slot chooses between. */
export const DESIGNS = [
  { id: 'hextech', name: 'Hextech' },
  { id: 'chemtech', name: 'Chemtech' },
  { id: 'shimmer', name: 'Shimmer' },
] as const;
export type DesignId = (typeof DESIGNS)[number]['id'];
export const isDesign = (v: unknown): v is DesignId => DESIGNS.some((d) => d.id === v);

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
  { id: 'design', name: 'Ship design', need: `Reach "${STARS[1]}" in a daily`, unlocked: (p) => p.bestAltitude >= STARS[0] },
  { id: 'smoke', name: 'Rainbow steam', need: 'Hit 10 bullseyes in dailies', unlocked: (p) => p.bullseyes >= 10 },
];

/** What the ship wears; `design` is null for the plain wooden ship. */
export interface Look {
  flag: boolean;
  balloon: boolean;
  design: DesignId | null;
  smoke: boolean;
}
export const PLAIN_LOOK: Look = { flag: false, balloon: false, design: null, smoke: false };

/** The saved choice: true/false per decoration, a DesignId for the design slot. */
export type Chosen = Partial<Record<CosmeticId, boolean | string>>;

/** What the ship wears: the player's choice, limited to what is unlocked. */
export function lookFor(chosen: Chosen, p: Progress): Look {
  const open = (id: CosmeticId) => COSMETICS.find((c) => c.id === id)!.unlocked(p);
  return {
    flag: chosen.flag === true && open('flag'),
    balloon: chosen.balloon === true && open('balloon'),
    design: isDesign(chosen.design) && open('design') ? chosen.design : null,
    smoke: chosen.smoke === true && open('smoke'),
  };
}
