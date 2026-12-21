/** Shapes of the build-time snapshots in this folder (see scripts/fetch-data.ts). */

export interface Champion {
  id: string;
  name: string;
  title: string;
  tags: string[];
  /** Data Dragon "partype" (Mana, Energy, Fury…); "None" when it has none. */
  resource: string;
  /** Home region from Riot Universe; unaffiliated champions are 'Runeterra'. */
  region: string;
  /** YYYY-MM-DD, from the League of Legends Wiki. */
  releaseDate: string;
  /** Skins excluding the default one and chromas: the champion's entries in skins.json. */
  skins: number;
  blueEssence: number | null;
  rp: number | null;
  /** Caveats about the numbers, e.g. Kled's HP without Skaarl. */
  notes?: string[];
  stats: {
    hp: number;
    hpPerLevel: number;
    /** 0 unless the resource is Mana (Data Dragon puts technical values there). */
    mana: number;
    armor: number;
    magicResist: number;
    attackDamage: number;
    attackSpeed: number;
    attackRange: number;
    moveSpeed: number;
  };
}

export interface Item {
  id: string;
  name: string;
  /** Where it is bought: Summoner's Rift, or (for mode-only items) ARAM / Arena. */
  mode: 'SR' | 'ARAM' | 'Arena';
  /** Total cost in gold. */
  gold: number;
  /** Combine cost on top of the components. */
  goldBase: number;
  sell: number;
  tags: string[];
  from: string[];
  depth: number;
  consumable: boolean;
  stats: Record<string, number>;
}

/** Fan-compiled lore numbers (scripts/build-lore.ts), by champion id. */
export interface Lore {
  note: string;
  sources: Record<string, string>;
  /** Numbers left out on purpose, with the reason. */
  excluded?: Record<string, { age?: string; height?: string }>;
  /** Champions whose height is official (the Arcane chart), not a fan estimate. */
  officialHeight?: string[];
  champions: Record<string, { height?: number; age?: number }>;
}

/** A champion skin (not the default look, not a chroma), from the League of Legends Wiki. */
export interface Skin {
  /** `<champion id>-<skin number>` */
  id: string;
  /** Champion id (as in champions.json). */
  champion: string;
  /** Full name, e.g. "Dynasty Ahri". */
  name: string;
  /** Release year. */
  year: number;
  /** Store price in `currency`; null for special/unpriced skins. */
  cost: number | null;
  /** RP for store skins; BE for the few Blue Essence skins; null when unpriced. */
  currency: 'RP' | 'BE' | null;
  /** Skin lines (wiki "set"), e.g. ["Star Guardian"]. */
  lines: string[];
}

/** Values a monster question may ask about. */
export type MonsterStat = 'gold' | 'xp' | 'hp' | 'ad' | 'moveSpeed';

/**
 * A Summoner's Rift monster or lane minion (scripts/fetch-monsters.ts), with
 * its values when it first spawns: game files (CommunityDragon) checked
 * against the League of Legends Wiki.
 */
export interface Monster {
  id: string;
  name: string;
  group: 'Jungle camp' | 'Epic monster' | 'Minion';
  /** Seconds into the game of the first spawn; null when it has no fixed time (Elder). */
  spawn: number | null;
  /** Level at the first spawn: camps start at 1, epic monsters at a fixed level. */
  level: number;
  /** Gold to the champion who lands the killing blow (a global share included). */
  gold: number;
  /** Experience to the killer (a global share included). */
  xp: number;
  hp: number;
  ad: number;
  armor: number;
  magicResist: number;
  /** null for Baron Nashor, who never moves. */
  moveSpeed: number | null;
  attackRange: number;
  /** Growth per level after the first spawn (epic monsters). */
  perLevel?: { hp?: number; ad?: number; armor?: number; magicResist?: number };
  /** Values kept out of the questions, with the reason (sources disagree, value depends on the game). */
  excluded?: Partial<Record<MonsterStat, string>>;
  notes?: string[];
  /** Square portrait (CommunityDragon), for the data page. */
  icon?: string;
}

/** A number from a monster's buff, from the League of Legends Wiki's buff data. */
export interface Buff {
  id: string;
  /** Buff name, shown as the subject, e.g. "Infernal Might". */
  name: string;
  /** The monster that grants it. */
  source: string;
  kind: 'percent' | 'seconds' | 'amount';
  value: number;
  /** The full question (game text is English). */
  ask: string;
  /** Wiki page the number comes from. */
  wiki: string;
  /** Portrait of the monster that grants it, for the data page. */
  icon?: string;
}

/** A Summoner's Rift rule or structure number (turrets, gold, timers). */
export interface RiftFact {
  id: string;
  /** Subject shown on the card, e.g. "Outer turret". */
  name: string;
  topic: 'Structures' | 'Gold' | 'Timers and rules';
  kind: 'health' | 'gold' | 'other';
  value: number;
  /** The full question (game text is English). */
  ask: string;
  /** Wiki page the number comes from. */
  wiki: string;
  /** Set when the game files hold the same number. */
  gameFile?: string;
  /** Icon for the data page. */
  icon?: string;
}

/** Values of a summoner spell that Data Dragon and the wiki both state. */
export type SpellStat = 'cooldown' | 'range' | 'level';

/**
 * A summoner spell of Summoner's Rift or ARAM (scripts/fetch-summoners.ts):
 * the wiki's spell data, checked against Data Dragon.
 */
export interface SummonerSpell {
  /** Data Dragon id, e.g. "SummonerDot". */
  id: string;
  name: string;
  modes: ('SR' | 'ARAM')[];
  /** Seconds. */
  cooldown: number;
  /** Summoner level that unlocks it. */
  level: number;
  /** Cast range in units; null when it is "Self" or "Global" (see rangeText). */
  range: number | null;
  rangeText: string;
  /** Smite: charges and the seconds one takes to come back. */
  charges?: number;
  recharge?: number;
  /** Data Dragon's one-line tooltip. */
  description: string;
  /** The wiki's full effect text, wiki markup removed. */
  effect: string;
  /** What it turns into during the game (Unleashed Teleport, Unleashed and Primal Smite), with the wiki's effect text. */
  upgrades?: { name: string; effect: string }[];
  /** Values the two sources disagree on, with both numbers. */
  excluded?: Partial<Record<SpellStat, string>>;
  icon: string;
  wiki: string;
}

/** A number of a summoner spell or its upgrade: its cooldown and range, or one from the wiki's effect text. */
export interface SpellFact {
  id: string;
  /** The spell this number belongs to (its row on the data page). */
  spell: string;
  /** The subject, when it is an upgrade, e.g. "Unleashed Smite"; otherwise the spell. */
  name: string;
  /** What the number is, e.g. "Shield at level 1". */
  label: string;
  kind: 'cooldown' | 'seconds' | 'percent' | 'amount' | 'range';
  value: number;
  /** The full question (game text is English). */
  ask: string;
  /** Why it is never asked (sources disagree, too fine to guess). */
  excluded?: string;
  wiki: string;
}

export interface SummonerData {
  patch: string;
  fetchedAt: string;
  sources: Record<string, { url: string; fields: string[]; license?: string; note?: string }>;
  spells: SummonerSpell[];
  facts: SpellFact[];
}

export interface MonsterData {
  patch: string;
  fetchedAt: string;
  sources: Record<string, { url: string; fields: string[]; license?: string; note?: string }>;
  monsters: Monster[];
  buffs: Buff[];
  rift: RiftFact[];
}
