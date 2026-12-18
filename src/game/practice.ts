import { CATEGORIES, CLOSEST_TEMPLATES, type Category } from '../puzzles/templates';
import { BANDS } from './scoring';
import { ENDLESS_START, Game } from './state';
import type { Band } from './types';

/**
 * Practice: endless questions from one category, at the daily's pace (same
 * time limits, same card), with no sinking and no record. The run lives only
 * in memory: nothing is saved, logged or sent.
 */
export function practiceGame(category: Category, rng: () => number): Game {
  const templates = CLOSEST_TEMPLATES.filter((t) => t.category === category);
  if (!templates.length) throw new Error(`no templates in ${category}`);
  return new Game(rng, { total: Infinity, open: true, startAltitude: ENDLESS_START, templates });
}

/** The categories practice offers, with their number of question types. */
export function practiceCategories(): { category: Category; types: number }[] {
  return CATEGORIES.map((category) => ({ category, types: CLOSEST_TEMPLATES.filter((t) => t.category === category).length }))
    .filter((c) => c.types > 0);
}

export interface PracticeSummary {
  answers: number;
  /** Answers per band, in BANDS order. */
  counts: Record<Band, number>;
  /** Share of nice-or-better answers, 0-100. */
  goodPct: number;
}

export function practiceSummary(bands: readonly Band[]): PracticeSummary {
  const counts = Object.fromEntries(BANDS.map((b) => [b, 0])) as Record<Band, number>;
  for (const b of bands) counts[b]++;
  const good = counts.perfect + counts.great + counts.good;
  return { answers: bands.length, counts, goodPct: bands.length ? Math.round((good / bands.length) * 100) : 0 };
}
