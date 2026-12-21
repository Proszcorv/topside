import { CLOSEST_TEMPLATES, templatesFor } from '../puzzles/templates';
import { mulberry32 } from '../render/random';
import { addDays, seedFor } from './daily';
import { DAILY_ROUNDS, Game, questionKey, RoundSource, type Avoid } from './state';

/**
 * From this day on a daily steers away from the previous days' question
 * types and questions. Days before it keep their original rounds, so saved
 * answers still replay to the same results.
 */
export const VARIETY_FROM = '2026-12-19';
/** How many earlier days a daily looks back at. */
const LOOKBACK = 2;
/**
 * From this day on (earlier days stay as they were played): no exact
 * question comes back within QUESTION_LOOKBACK days, and name targets that
 * many answers share (champions of 2009) come rarely.
 */
export const SPREAD_FROM = '2026-12-21';
const QUESTION_LOOKBACK = 30;
/**
 * From this day on (earlier days stay as they were played) new questions
 * matter more than a fixed mix: a daily takes the categories and question
 * types asked least in the last week, questions not asked in the last
 * FRESH_LOOKBACK days, and three
 * name rounds instead of four, so no category comes every day just because
 * "Name it" needs it (see RoundSource.makeFresh).
 */
export const FRESH_FROM = '2026-12-24';
const FRESH_LOOKBACK = 30;
/** Categories and question types count over a shorter span, so a category rare long ago does not come every day to catch up. */
const FRESH_MIX_LOOKBACK = 7;
const categoryOf = new Map(CLOSEST_TEMPLATES.map((t) => [t.id, t.category]));

/** How often each question came in the FRESH_LOOKBACK days before `day`, and each category and question type in the FRESH_MIX_LOOKBACK days (a new object each call). */
function freshSeen(day: string): Record<string, number> {
  const seen: Record<string, number> = {};
  const add = (k: string) => { seen[k] = (seen[k] ?? 0) + 1; };
  for (let k = 1; k <= FRESH_LOOKBACK; k++) {
    const [t, q] = dayRounds(addDays(day, -k));
    if (k <= FRESH_MIX_LOOKBACK) t.forEach((id) => { add(id); add(`cat:${categoryOf.get(id)}`); });
    q.forEach((x) => add(`q:${x}`));
  }
  return seen;
}

/** The options that pick a day's rounds. */
function sourceOptions(day: string) {
  return day >= FRESH_FROM
    ? { avoid: undefined, fresh: freshSeen(day), spreadTargets: true }
    : { avoid: dailyAvoid(day), fresh: undefined, spreadTargets: day >= SPREAD_FROM };
}

const roundsMemo = new Map<string, string[][]>();

/** Template ids and question keys of a day's rounds. */
function dayRounds(day: string): string[][] {
  const hit = roundsMemo.get(day);
  if (hit) return hit;
  const o = sourceOptions(day);
  const src = new RoundSource(mulberry32(seedFor(day)), o.avoid, templatesFor(day), undefined, o.spreadTargets, o.fresh);
  const out: string[][] = [[], []];
  for (let i = 0; i < DAILY_ROUNDS; i++) {
    const r = src.get(i);
    out[0].push(r.template.id);
    out[1].push(questionKey(r));
  }
  roundsMemo.set(day, out);
  return out;
}

/** What a day's daily should not repeat: yesterday's question types, and the questions of the last LOOKBACK (from SPREAD_FROM: QUESTION_LOOKBACK) days. */
export function dailyAvoid(day: string): Avoid | undefined {
  if (day < VARIETY_FROM) return undefined;
  const templates = new Set<string>();
  const questions = new Set<string>();
  const back = day >= SPREAD_FROM ? QUESTION_LOOKBACK : LOOKBACK;
  for (let k = 1; k <= back; k++) {
    const prev = addDays(day, -k);
    const [t, q] = dayRounds(prev);
    // only yesterday's types count as stale; questions stay out for longer
    if (k === 1) t.forEach((x) => templates.add(x));
    q.forEach((x) => questions.add(x));
  }
  return { templates, questions };
}

/** A fresh game of a day's daily. */
export function dailyGame(day: string): Game {
  return new Game(mulberry32(seedFor(day)), { total: DAILY_ROUNDS, templates: templatesFor(day), ...sourceOptions(day) });
}
