/**
 * Ship designs, earned by playing dailies (archive and practice never count).
 * Each achievement unlocks one; the ship wears one at a time, or none (wooden).
 */

/** What the unlocks look at: the best streak ever, the best daily altitude and all bullseyes. */
export interface Progress {
  bestStreak: number;
  bestAltitude: number;
  bullseyes: number;
}

export interface Design {
  id: 'chemtech' | 'hextech' | 'shimmer';
  name: string;
  /** How to earn it, shown while locked. */
  need: string;
  unlocked: (p: Progress) => boolean;
}

export const DESIGNS = [
  { id: 'chemtech', name: 'Chemtech', need: 'Fly a 3-day streak', unlocked: (p) => p.bestStreak >= 3 },
  { id: 'hextech', name: 'Hextech', need: 'Fly a 7-day streak', unlocked: (p) => p.bestStreak >= 7 },
  { id: 'shimmer', name: 'Shimmer', need: 'Hit 10 bullseyes in dailies', unlocked: (p) => p.bullseyes >= 10 },
] as const satisfies readonly Design[];
export type DesignId = Design['id'];
export const isDesign = (v: unknown): v is DesignId => DESIGNS.some((d) => d.id === v);

/** What the ship wears; `design` is null for the plain wooden ship. */
export interface Look {
  design: DesignId | null;
}
export const PLAIN_LOOK: Look = { design: null };

/** The saved choice (`design`: a DesignId, `at`: when it was picked, ms); keys of the old decorations are ignored. */
export type Chosen = Partial<Record<string, boolean | string | number>>;

/** What the ship wears: the player's choice, if it is unlocked. */
export function lookFor(chosen: Chosen, p: Progress): Look {
  const d = DESIGNS.find((x) => x.id === chosen.design);
  return { design: d && d.unlocked(p) ? d.id : null };
}
