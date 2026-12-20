import type { Answer } from '../puzzles/rounds';
import { CATEGORIES, type Category } from '../puzzles/templates';
import { dailyGame } from './dailyRounds';
import { replayDaily } from './replay';
import { nextCombo } from './scoring';
import type { History } from './storage';
import type { Band } from './types';

/** How the answers of one category landed. */
export interface CategoryStat {
  category: Category;
  answers: number;
  /** Bullseye, so close or nice. */
  good: number;
  perfect: number;
}

export interface LogStats {
  bullseyes: number;
  /** Longest run of bullseye/so-close/nice answers in one daily. */
  bestCombo: number;
  /** Finished dailies with no "off" or "way off" answer. */
  clean: number;
  /** Categories with at least one answer, best share of good answers first. */
  categories: CategoryStat[];
  /** Best and worst category, once each has enough answers to mean something. */
  strongest?: Category;
  weakest?: Category;
}

const GOOD: readonly Band[] = ['perfect', 'great', 'good'];
/** Answers a category needs before it can be called strongest or weakest. */
export const MIN_ANSWERS = 3;

/**
 * Highlights of every finished daily. Bands come from the history; the
 * categories and combos need the saved answers, replayed through the day's
 * seed (a day whose data changed since is skipped there).
 */
export function logStats(history: History, saves: readonly { day: string; answers: readonly Answer[] }[]): LogStats {
  const flown: Flown[] = [];
  for (const { day, answers } of saves) {
    try {
      flown.push(replayDaily(day, answers).log.map(({ round, out }) => ({ category: round.template.category, band: out.band, combo: out.combo })));
    } catch {
      // the data changed since: this day cannot be replayed
    }
  }
  return summarize(history, flown);
}

/**
 * The same from the bands alone (another player's flights, as a group shows
 * them): each day's seed gives its rounds, and so their categories.
 */
export function logFromBands(history: History): LogStats {
  const flown: Flown[] = [];
  for (const [day, rec] of Object.entries(history)) {
    try {
      const game = dailyGame(day);
      let combo = 0;
      flown.push(rec.bands.map((band, i) => ({ category: game.roundAt(i).template.category, band, combo: (combo = nextCombo(combo, band)) })));
    } catch {
      // the data changed since: this day cannot be rebuilt
    }
  }
  return summarize(history, flown);
}

/** One flown daily: per round, its category, band and the combo after it. */
type Flown = { category: Category; band: Band; combo: number }[];

function summarize(history: History, flown: readonly Flown[]): LogStats {
  let bullseyes = 0;
  let clean = 0;
  for (const rec of Object.values(history)) {
    bullseyes += rec.bands.filter((b) => b === 'perfect').length;
    if (rec.bands.length && rec.bands.every((b) => b !== 'bad' && b !== 'miss')) clean++;
  }

  let bestCombo = 0;
  const byCat = new Map<Category, CategoryStat>();
  for (const day of flown) {
    for (const { category: c, band, combo } of day) {
      bestCombo = Math.max(bestCombo, combo);
      const s = byCat.get(c) ?? { category: c, answers: 0, good: 0, perfect: 0 };
      s.answers++;
      if (GOOD.includes(band)) s.good++;
      if (band === 'perfect') s.perfect++;
      byCat.set(c, s);
    }
  }

  const share = (s: CategoryStat) => s.good / s.answers;
  const categories = [...byCat.values()].sort((a, b) => share(b) - share(a) || b.answers - a.answers || CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));
  const ranked = categories.filter((s) => s.answers >= MIN_ANSWERS);
  const strongest = ranked.length >= 2 ? ranked[0].category : undefined;
  const weakest = ranked.length >= 2 && share(ranked[ranked.length - 1]) < share(ranked[0]) ? ranked[ranked.length - 1].category : undefined;
  return { bullseyes, bestCombo, clean, categories, strongest, weakest };
}
